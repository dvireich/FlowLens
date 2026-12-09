import fs from "node:fs";
import path from "node:path";
import { runCmd } from "../../src/core/git-utils.js";

/**
 * The shape of dotnet/eShop's app host: projects in folders like `src/Basket.API`, added by a helper
 * under Aspire names (`basket-api`) rather than `AddProject<Projects.X>`, so no project learns its
 * Aspire name and every reference reads as a resource that the Aspire names use. Redis keeps
 * baskets, a Postgres database keeps the catalog, and a RabbitMQ event bus carries events.
 */
export const ASPIRE_NAMES_FILES: Record<string, string> = {
  "src/Shop.AppHost/Shop.AppHost.csproj": `<Project Sdk="Aspire.AppHost.Sdk/9.0.0">
  <ItemGroup>
    <ProjectReference Include="..\\Basket.API\\Basket.API.csproj" />
    <ProjectReference Include="..\\Catalog.API\\Catalog.API.csproj" />
    <ProjectReference Include="..\\WebApp\\WebApp.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Shop.AppHost/AppHost.cs": `var builder = DistributedApplication.CreateBuilder(args);

var redis = builder.AddRedis("redis");
var rabbitMq = builder.AddRabbitMQ("eventbus");
var postgres = builder.AddPostgres("postgres");
var catalogDb = postgres.AddDatabase("catalogdb");

var basketApi = builder.AddDotnetProject("basket-api", "../Basket.API")
    .WithReference(redis)
    .WithReference(rabbitMq);

var catalogApi = builder.AddDotnetProject("catalog-api", "../Catalog.API")
    .WithReference(rabbitMq)
    .WithReference(catalogDb);

builder.AddDotnetProject("webapp", "../WebApp")
    .WithReference(basketApi)
    .WithReference(catalogApi);

builder.Build().Run();
`,
  "src/Basket.API/Basket.API.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\EventBusRabbitMQ\\EventBusRabbitMQ.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Basket.API/Program.cs": `var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
app.MapGet("/basket/{id}", (string id) => id);
app.Run();
`,
  "src/Basket.API/Repositories/RedisBasketRepository.cs": `using StackExchange.Redis;

namespace Basket.API.Repositories;

/// <summary>Keeps each customer's basket in Redis.</summary>
public class RedisBasketRepository(IConnectionMultiplexer redis)
{
    public string? GetBasket(string id) => redis.GetDatabase().StringGet(id);
}
`,
  "src/Catalog.API/Catalog.API.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web">
  <ItemGroup>
    <ProjectReference Include="..\\EventBusRabbitMQ\\EventBusRabbitMQ.csproj" />
  </ItemGroup>
</Project>
`,
  "src/Catalog.API/Program.cs": `var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
app.MapGet("/items", () => "[]");
app.Run();
`,
  "src/Catalog.API/Infrastructure/CatalogContext.cs": `using Microsoft.EntityFrameworkCore;

namespace Catalog.API.Infrastructure;

/// <summary>The catalog's tables.</summary>
public class CatalogContext(DbContextOptions<CatalogContext> options) : DbContext(options)
{
}
`,
  "src/EventBusRabbitMQ/EventBusRabbitMQ.csproj": `<Project Sdk="Microsoft.NET.Sdk" />
`,
  "src/EventBusRabbitMQ/RabbitMQEventBus.cs": `using RabbitMQ.Client;

namespace EventBusRabbitMQ;

/// <summary>Publishes integration events on RabbitMQ.</summary>
public class RabbitMQEventBus(IConnection connection)
{
    public void Publish(string message) => connection.CreateModel();
}
`,
  "src/WebApp/WebApp.csproj": `<Project Sdk="Microsoft.NET.Sdk.Web" />
`,
  "src/WebApp/Program.cs": `var builder = WebApplication.CreateBuilder(args);
var app = builder.Build();
app.MapGet("/", () => "shop");
app.Run();
`
};

export async function writeAspireNamesRepo(dir: string): Promise<string> {
  for (const [rel, body] of Object.entries(ASPIRE_NAMES_FILES)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  await runCmd("git", ["init", "-b", "main"], dir);
  await runCmd("git", ["config", "user.name", "MoleCode Tests"], dir);
  await runCmd("git", ["config", "user.email", "tests@molecode.dev"], dir);
  await runCmd("git", ["add", "-A"], dir);
  await runCmd("git", ["commit", "-m", "aspire names"], dir);
  return dir;
}
