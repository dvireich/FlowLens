import fs from "node:fs";
import path from "node:path";
import type { ArchitectureOperationInput } from "../../src/core/architecture-operation.js";
import { runCmd } from "../../src/core/git-utils.js";
import type { SystemContext } from "../../src/core/system-picture.js";

/**
 * A small shop that runs as several processes, the way real services do: a storefront calls the
 * order API, the API keeps orders in a Cosmos container and publishes an event, a fulfilment worker
 * consumes it and charges the payments service through its generated client, and an Aspire app host
 * wires them together. With `withDesignDoc`, the repository also has its authors' design doc.
 */
export const SHOP_FILES: Record<string, string> = {
  "src/Shop.AppHost/Shop.AppHost.csproj": `<Project Sdk="Aspire.AppHost.Sdk/9.0.0">
  <ItemGroup>
    <ProjectReference Include="..\\Shop.Api\\Shop.Api.csproj" />
    <ProjectReference Include="..\\Shop.Fulfilment\\Shop.Fulfilment.csproj" />
    <ProjectReference Include="..\\Shop.Payments\\Shop.Payments.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Shop.AppHost/AppHost.cs": `var builder = DistributedApplication.CreateBuilder(args);

var cosmos = builder.AddAzureCosmosDB("cosmos");
var ordersDb = cosmos.AddCosmosDatabase("orders-db");
ordersDb.AddContainer("orders", "/id");
var bus = builder.AddRabbitMQ("eventbus");

var payments = builder.AddProject<Projects.Shop_Payments>("payments");
var api = builder.AddProject<Projects.Shop_Api>("order-api")
    .WithReference(cosmos)
    .WithReference(bus);
var fulfilment = builder.AddProject<Projects.Shop_Fulfilment>("fulfilment")
    .WithReference(bus)
    .WithReference(payments);
builder.AddViteApp("storefront", "../../ui/storefront")
    .WithReference(api);

builder.Build().Run();
`,
  "src/Shop.Api/Shop.Api.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\Shop.Contracts\\Shop.Contracts.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Shop.Api/Program.cs": `using Shop.Api;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddAuthentication().AddJwtBearer();
var app = builder.Build();
app.UseAuthentication();
app.MapOrderEndpoints();
app.Run();
`,
  "src/Shop.Api/OrderEndpoints.cs": `namespace Shop.Api;

/// <summary>Takes orders from the storefront and records them.</summary>
public static class OrderEndpoints
{
    public static void MapOrderEndpoints(this WebApplication app)
    {
        var orders = app.MapGroup(ShopRoutes.Orders).RequireAuthorization();
        orders.MapPost("", (PlaceOrder request, OrderBook book) => book.PlaceAsync(request));
        orders.MapGet($"/{{{ShopRoutes.OrderId}}}", (string orderId, OrderBook book) => book.FindAsync(orderId));
    }
}
`,
  "src/Shop.Api/OrderBook.cs": `namespace Shop.Api;

/// <summary>Records orders in the orders container and tells the rest of the shop.</summary>
public sealed class OrderBook(CosmosClient cosmos, IEventBus bus)
{
    public async Task<Order> PlaceAsync(PlaceOrder request)
    {
        var container = cosmos.GetContainer("orders-db", ShopRoutes.OrdersContainer);
        var order = new Order(request.Sku);
        await container.CreateItemAsync(order);
        await bus.PublishAsync(new OrderPlacedEvent(order.Id));
        return order;
    }

    public Task<Order?> FindAsync(string orderId) => Task.FromResult<Order?>(null);
}
`,
  "src/Shop.Contracts/Shop.Contracts.csproj": `<Project Sdk="Microsoft.NET.Sdk" />
`,
  "src/Shop.Contracts/ShopRoutes.cs": `namespace Shop.Contracts;

public static class ShopRoutes
{
    public const string OrderId = "orderId";
    public const string Orders = "/orders";
    public const string OrdersContainer = "orders";
    public const string Charge = "/payments/charge";
}

public sealed record OrderPlacedEvent(string OrderId);
public sealed record PlaceOrder(string Sku);
public sealed record Order(string Sku) { public string Id { get; } = Guid.NewGuid().ToString(); }
`,
  "src/Shop.Fulfilment/Shop.Fulfilment.csproj": `<Project Sdk="Microsoft.NET.Sdk.Worker">
  <ItemGroup>
    <ProjectReference Include="..\\Shop.Contracts\\Shop.Contracts.csproj" />
    <ProjectReference Include="..\\Shop.Payments.Client\\Shop.Payments.Client.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Shop.Fulfilment/FulfilmentWorker.cs": `using Shop.Payments.Client;

namespace Shop.Fulfilment;

/// <summary>Charges and ships each order once it is placed.</summary>
public sealed class FulfilmentWorker(PaymentsClient payments) : BackgroundService, IIntegrationEventHandler<OrderPlacedEvent>
{
    protected override Task ExecuteAsync(CancellationToken ct) => Task.CompletedTask;

    public async Task Handle(OrderPlacedEvent placed) => await payments.ChargeAsync(placed.OrderId);
}
`,
  "src/Shop.Payments/Shop.Payments.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\Shop.Contracts\\Shop.Contracts.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Shop.Payments/Program.cs": `var app = WebApplication.CreateBuilder(args).Build();
app.MapPost(ShopRoutes.Charge, (ChargeRequest request) => PaymentGateway.Charge(request));
app.Run();
`,
  "src/Shop.Payments/PaymentGateway.cs": `namespace Shop.Payments;

/// <summary>Charges a card through the card network.</summary>
public static class PaymentGateway
{
    private static readonly HttpClient Network = new() { BaseAddress = new Uri("https://api.cardnetwork.net") };

    public static async Task<IResult> Charge(ChargeRequest request)
    {
        await Network.PostAsJsonAsync("/v1/charges", request);
        return Results.Ok();
    }
}

public sealed record ChargeRequest(string OrderId);
`,
  "src/Shop.Payments.Client/Shop.Payments.Client.csproj": `<Project Sdk="Microsoft.NET.Sdk" />
`,
  "src/Shop.Payments.Client/PaymentsClient.cs": `namespace Shop.Payments.Client;

/// <summary>Calls the payments service.</summary>
public sealed class PaymentsClient(HttpClient http)
{
    public Task ChargeAsync(string orderId) => http.PostAsJsonAsync("/payments/charge", new { orderId });
}
`,
  "ui/storefront/package.json": `{
  "name": "storefront",
  "private": true,
  "scripts": { "dev": "vite", "build": "vite build" },
  "devDependencies": { "vite": "^5.0.0" }
}
`,
  "ui/storefront/src/main.ts": `import { placeOrder } from "./orders";

/** The shop window: a customer picks a product and places an order. */
export function renderStorefront(root: HTMLElement): void {
  const button = document.createElement("button");
  button.textContent = "Buy";
  button.addEventListener("click", () => void placeOrder("sku-1"));
  root.append(button);
}
`,
  "ui/storefront/src/orders.ts": `/** Sends the customer's order to the order API. */
export async function placeOrder(sku: string): Promise<void> {
  await fetch("/orders", { method: "POST", body: JSON.stringify({ sku }) });
}
`
};

export const SHOP_DESIGN_DOC = `# Shop: system design

## System at a glance

\`\`\`mermaid
flowchart LR
    C["Customer"] --> S["Storefront"]
    S -->|"place order"| A["Order API"]
    A -->|"save order"| D[("Orders database")]
    A -.->|"order placed"| F["Fulfilment worker"]
    F -->|"charge card"| P["Payments service"]
    P --> N["Card network"]
\`\`\`

The order API owns the orders; fulfilment never reads them directly.
`;

export async function writeShopRepo(dir: string, options: { withDesignDoc?: boolean } = {}): Promise<string> {
  const files = { ...SHOP_FILES, ...(options.withDesignDoc ? { "docs/system-design.md": SHOP_DESIGN_DOC } : {}) };
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "MoleCode Tests"], dir);
  await runCmd("git", ["config", "user.email", "tests@molecode.dev"], dir);
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "shop"], dir);
  return dir;
}

const PART_OF: Array<[RegExp, string, { en: [string, string]; he: [string, string] }]> = [
  [/^ui\/storefront\//, "storefront", { en: ["Storefront", "Shows the shop and sends each order the customer places."], he: ["חלון החנות", "מציג את החנות ושולח כל הזמנה שהלקוח מבצע."] }],
  [/^src\/Shop\.Api\//, "orders", { en: ["Order API", "Takes orders, keeps them in the orders container and announces each one."], he: ["ממשק ההזמנות", "מקבל הזמנות, שומר אותן ומודיע על כל אחת."] }],
  [/^src\/Shop\.Fulfilment\//, "fulfilment", { en: ["Fulfilment worker", "Charges and ships each order once it is placed."], he: ["עובד המשלוחים", "מחייב ושולח כל הזמנה ברגע שהיא בוצעה."] }],
  [/^src\/Shop\.Payments/, "payments", { en: ["Payments service", "Charges a card through the card network."], he: ["שירות התשלומים", "מחייב כרטיס דרך רשת הכרטיסים."] }],
  [/./, "host", { en: ["Shop host and contracts", "Wires the shop's processes together and holds the routes and orders contracts."], he: ["מארח החנות והחוזים", "מחבר את תהליכי החנות ושומר את החוזים המשותפים."] }]
];

/**
 * A model that answers the two architecture prompts from the evidence it is given: the tree by
 * process, and the system picture around it. With a design doc in the evidence, it names the store
 * the way the doc does; without one, the way the app host does.
 */
export function scriptedShopModel(options: { failPictures?: number } = {}) {
  const seen = { systemPrompts: [] as string[], treePrompts: 0 };
  let failPictures = options.failPictures ?? 0;
  const fn = async (prompt: string) => {
    const lastLine = prompt.slice(prompt.lastIndexOf("\n") + 1);
    if (prompt.includes("# Skill: molecode-system-picture")) {
      seen.systemPrompts.push(prompt);
      if (failPictures > 0) {
        failPictures -= 1;
        throw new Error("the model is unavailable");
      }
      const input = JSON.parse(lastLine) as Pick<SystemContext, "language" | "designDocs"> & {
        components: Array<{ id: string; units: Array<{ id: string; files: string[] }> }>;
      };
      const he = input.language === "he";
      const unitOf = (file: string) => input.components.flatMap((c) => c.units).find((u) => u.files.includes(file))?.id;
      const fromDoc = (input.designDocs ?? []).some((d) => d.text.includes("Orders database"));
      return {
        text: JSON.stringify({
          actors: [{ id: "customer", name: he ? "לקוח" : "Customer", purpose: he ? "קונה בחנות." : "Buys from the shop." }],
          stores: [{ id: "orders-db", name: fromDoc ? "Orders database" : "orders-db", units: [unitOf("src/Shop.Api/OrderBook.cs")].filter(Boolean) }],
          externals: [{ id: "card-network", name: he ? "רשת הכרטיסים" : "Card network", units: [unitOf("src/Shop.Payments/PaymentGateway.cs")].filter(Boolean) }],
          zones: [{ id: "shop-backend", name: he ? "שרתי החנות" : "Shop back end" }],
          placement: { orders: "shop-backend", fulfilment: "shop-backend", payments: "shop-backend", "orders-db": "shop-backend" },
          links: [
            { from: "customer", to: "orders", label: he ? "בודק הזמנה" : "looks up an order" },
            { from: "storefront", to: "orders", label: he ? "מבצע הזמנה" : "place order" },
            { from: "orders", to: "orders-db", label: he ? "שומר הזמנה" : "save order" },
            { from: "orders", to: "fulfilment", label: he ? "הזמנה בוצעה" : "order placed", async: true },
            { from: "fulfilment", to: "payments", label: he ? "חיוב כרטיס" : "charge card" },
            { from: "payments", to: "card-network", label: he ? "אישור חיוב" : "authorize charge" }
          ],
          centralFlow: {
            title: he ? "הזמנה מהחנות" : "Placing an order",
            steps: [
              { from: "storefront", to: "orders", label: he ? "שולח את ההזמנה" : "Sends the order", units: [unitOf("ui/storefront/src/orders.ts")] },
              { from: "orders", to: "orders-db", label: he ? "שומר אותה" : "Saves it", units: [unitOf("src/Shop.Api/OrderBook.cs")] },
              { from: "orders", to: "fulfilment", label: he ? "מודיע שבוצעה" : "Announces it", units: [unitOf("src/Shop.Api/OrderBook.cs")] },
              { from: "fulfilment", to: "payments", label: he ? "מבקש חיוב" : "Asks for the charge", units: [unitOf("src/Shop.Fulfilment/FulfilmentWorker.cs")] },
              // A long flow, as real ones are: its controls must stay in reach however far it goes.
              ...Array.from({ length: 10 }, (_, i) => ({
                from: "orders",
                to: "orders-db",
                label: he ? `בודק שוב (${i + 1})` : `Checks it again (${i + 1})`,
                units: [unitOf("src/Shop.Api/OrderBook.cs")]
              }))
            ]
          }
        })
      };
    }
    if (prompt.includes("# Skill: molecode-architecture")) {
      seen.treePrompts += 1;
      const input = JSON.parse(lastLine) as ArchitectureOperationInput;
      const he = input.language === "he";
      const layers = PART_OF.map(([, id, words]) => ({
        id,
        name: (he ? words.he : words.en)[0],
        purpose: (he ? words.he : words.en)[1],
        calls: [],
        units: input.units.filter((u) => PART_OF.find(([re]) => re.test(u.files[0] ?? ""))?.[1] === id).map((u) => u.id)
      })).filter((l) => l.units.length > 0);
      return { text: JSON.stringify({ layers }) };
    }
    return { text: "The order is placed, saved and then charged." };
  };
  return { fn, seen };
}
