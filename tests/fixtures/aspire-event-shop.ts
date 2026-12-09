import fs from "node:fs";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";

/**
 * The shape of dotnet/eShop today: an Aspire app host (an Exe with the `Aspire.Hosting.AppHost`
 * package) that adds projects by folder with `AddDotnetProject`, one Postgres server with a database
 * per service, and a RabbitMQ event bus behind an `IEventBus` abstraction. The ordering service
 * publishes integration events, the catalog and the web shop subscribe to them, the web shop serves
 * pages (no routes the code lists) to a person in a browser, and a phone app (MAUI) has screens.
 */
export const ASPIRE_EVENT_SHOP_FILES: Record<string, string> = {
  "src/Shop.AppHost/Shop.AppHost.csproj": `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
  </PropertyGroup>
  <ItemGroup>
    <PackageReference Include="Aspire.Hosting.AppHost" />
    <PackageReference Include="Aspire.Hosting.RabbitMQ" />
    <PackageReference Include="Aspire.Hosting.PostgreSQL" />
  </ItemGroup>
</Project>
`,
  "src/Shop.AppHost/AppHost.cs": `var builder = DistributedApplication.CreateBuilder(args);

var rabbitMq = builder.AddRabbitMQ("eventbus");
var postgres = builder.AddPostgres("postgres");
var catalogDb = postgres.AddDatabase("catalogdb");
var orderDb = postgres.AddDatabase("orderingdb");

var catalogApi = builder.AddDotnetProject("catalog-api", "../Catalog.API").WithReference(rabbitMq).WithReference(catalogDb);
var orderingApi = builder.AddDotnetProject("ordering-api", "../Ordering.API").WithReference(rabbitMq).WithReference(orderDb);
builder.AddDotnetProject("webapp", "../WebApp").WithReference(rabbitMq).WithReference(catalogApi).WithReference(orderingApi);

builder.Build().Run();
`,
  "src/EventBus/EventBus.csproj": `<Project Sdk="Microsoft.NET.Sdk">
</Project>
`,
  "src/EventBus/Abstractions/IEventBus.cs": `namespace EventBus.Abstractions;

/// <summary>Sends integration events to every service that subscribed to them.</summary>
public interface IEventBus
{
    Task PublishAsync(IntegrationEvent @event);
}

public interface IIntegrationEventHandler<in TEvent> where TEvent : IntegrationEvent
{
    Task Handle(TEvent @event);
}

public record IntegrationEvent;
`,
  "src/EventBusRabbitMQ/EventBusRabbitMQ.csproj": `<Project Sdk="Microsoft.NET.Sdk">
  <ItemGroup>
    <ProjectReference Include="..\\EventBus\\EventBus.csproj" />
  </ItemGroup>
</Project>
`,
  "src/EventBusRabbitMQ/RabbitMQEventBus.cs": `using RabbitMQ.Client;
using EventBus.Abstractions;

namespace EventBusRabbitMQ;

/// <summary>The event bus over RabbitMQ: publishes each event to the exchange and hands deliveries to their handlers.</summary>
public sealed class RabbitMQEventBus(IConnection connection) : IEventBus
{
    public Task PublishAsync(IntegrationEvent @event) => Task.CompletedTask;
}
`,
  "src/Catalog.API/Catalog.API.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\EventBusRabbitMQ\\EventBusRabbitMQ.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Catalog.API/Program.cs": `var builder = WebApplication.CreateBuilder(args);
builder.AddNpgsqlDbContext<CatalogContext>("catalogdb");
builder.AddRabbitMqEventBus("eventbus").AddSubscription<OrderStartedIntegrationEvent, OrderStartedIntegrationEventHandler>();
var app = builder.Build();
app.MapGet("/api/catalog/items", () => "[]");
app.Run();
`,
  "src/Catalog.API/IntegrationEvents/OrderStartedIntegrationEventHandler.cs": `using EventBus.Abstractions;

namespace Catalog.API.IntegrationEvents;

/// <summary>Holds the stock of an order that was just started.</summary>
public class OrderStartedIntegrationEventHandler : IIntegrationEventHandler<OrderStartedIntegrationEvent>
{
    public Task Handle(OrderStartedIntegrationEvent @event) => Task.CompletedTask;
}
`,
  "src/Catalog.API/Infrastructure/CatalogContext.cs": `using Microsoft.EntityFrameworkCore;

namespace Catalog.API.Infrastructure;

/// <summary>The catalog's tables.</summary>
public class CatalogContext(DbContextOptions<CatalogContext> options) : DbContext(options)
{
}
`,
  "src/Ordering.API/Ordering.API.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\EventBusRabbitMQ\\EventBusRabbitMQ.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Ordering.API/Program.cs": `var builder = WebApplication.CreateBuilder(args);
builder.AddNpgsqlDbContext<OrderingContext>("orderingdb");
builder.AddRabbitMqEventBus("eventbus");
var app = builder.Build();
app.MapPost("/api/orders", (OrderService orders) => orders.Start());
app.Run();
`,
  "src/Ordering.API/OrderService.cs": `using EventBus.Abstractions;

namespace Ordering.API;

/// <summary>Starts an order and tells the other services about it.</summary>
public class OrderService(IEventBus eventBus)
{
    public async Task Start()
    {
        var orderStarted = new OrderStartedIntegrationEvent();
        await eventBus.PublishAsync(orderStarted);
        await eventBus.PublishAsync(new OrderStatusChangedIntegrationEvent());
    }
}
`,
  "src/Ordering.API/Infrastructure/OrderingContext.cs": `using Microsoft.EntityFrameworkCore;

namespace Ordering.API.Infrastructure;

/// <summary>The orders' tables.</summary>
public class OrderingContext(DbContextOptions<OrderingContext> options) : DbContext(options)
{
}
`,
  "src/WebApp/WebApp.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\EventBusRabbitMQ\\EventBusRabbitMQ.csproj" />
  </ItemGroup>
</Project>
`,
  "src/WebApp/Program.cs": `var builder = WebApplication.CreateBuilder(args);
builder.AddRabbitMqEventBus("eventbus").AddSubscription<OrderStatusChangedIntegrationEvent, OrderStatusChangedHandler>();
var app = builder.Build();
app.MapRazorComponents<App>();
app.Run();
`,
  "src/WebApp/Services/OrderStatusChangedHandler.cs": `using EventBus.Abstractions;

namespace WebApp.Services;

/// <summary>Tells the shopper's open pages that an order changed.</summary>
public class OrderStatusChangedHandler : IIntegrationEventHandler<OrderStatusChangedIntegrationEvent>
{
    public Task Handle(OrderStatusChangedIntegrationEvent @event) => Task.CompletedTask;
}
`,
  "src/ClientApp/ClientApp.csproj": `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <UseMaui>true</UseMaui>
  </PropertyGroup>
</Project>
`,
  "src/ClientApp/Views/CatalogView.cs": `namespace ClientApp.Views;

/// <summary>The catalog screen of the phone app.</summary>
public partial class CatalogView
{
}
`
};

export async function writeAspireEventShopRepo(dir: string): Promise<string> {
  for (const [rel, body] of Object.entries(ASPIRE_EVENT_SHOP_FILES)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["add", "-A"], dir);
  return dir;
}
