using System;
using System.Linq;
using System.Threading.Tasks;
using Eolent.Audit.Api;
using Eolent.Crm.Api;
using Eolent.Files.Api;
using Eolent.Files.Application;
using Eolent.Helpdesk.Api;
using Eolent.Identity.Api;
using Eolent.Jobs.Api;
using Eolent.Kernel.AspNetCore;
using Eolent.Kernel.Authorization;
using Eolent.Kernel.Data;
using Eolent.Kernel.Data.PostgreSql;
using Eolent.Kernel.Jobs;
using Eolent.Kernel.Mail;
using Eolent.Kernel.Modules;
using Eolent.Kernel.Testing;
using Eolent.Localization.Api;
using Eolent.Parties.Api;
using Eolent.Samples.ServiceDesk;
using Eolent.Settings.Api;
using Eolent.Tenants.Api;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

// The IT service desk of one department: tenancy, permissions, Parties and the CRM (who writes in), Helpdesk (what they write about), files (the texts of messages and articles), jobs (the time rules),
// settings, audit, localization and the OpenAPI description. Authentication is the test token issuer: THIS SAMPLE IS NOT FOR PRODUCTION.
var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, EnvironmentName = SampleEnvironment.Name });
builder.Configuration.AddInMemoryCollection(Development.IdentitySettings());
var issuer = new TestTokenIssuer();
var connection = builder.Configuration["EOLENT_SAMPLE_CONNECTION"] ?? "Host=localhost;Port=5432;Username=postgres;Password=postgres;Database=eolent_service_desk";
var files = builder.Configuration["EOLENT_SAMPLE_FILES"] ?? System.IO.Path.Combine(System.IO.Path.GetTempPath(), "eolent-service-desk-files");
var keys = builder.Configuration["EOLENT_SAMPLE_KEYS"] ?? System.IO.Path.Combine(System.IO.Path.GetTempPath(), "eolent-service-desk-keys");
var outbox = new DevOutbox();

builder.Services.AddEolent(modules =>
{
    modules.AddModule(new TenantsModule());
    modules.AddModule(new IdentityModule());
    modules.AddModule(new AuditModule());
    modules.AddModule(new LocalizationModule());
    modules.AddModule(new SettingsModule());
    modules.AddModule(new JobsModule());
    modules.AddModule(new FilesModule(new FilesOptions { Folder = files }));
    modules.AddModule(new PartiesModule());
    modules.AddModule(new CrmModule());
    modules.AddModule(new HelpdeskModule());
});
builder.Services.AddEolentTenancy();
builder.Services.AddEolentAuthorization();
builder.Services.AddEolentSettings();
builder.Services.AddEolentJobs();
builder.Services.AddSingleton<IFeatureOverrideStore, InMemoryFeatureOverrideStore>();
builder.Services.AddEolentListQueries();
builder.Services.AddEolentDataProtection(new EolentDataProtectionOptions { ApplicationName = "service-desk-sample", KeysPath = keys });
builder.Services.AddEolentData<ServiceDeskContext>((_, options) => options.UseEolentPostgreSql(connection));
builder.Services.AddEolentAudit();
builder.Services.AddEolentOutbox();
builder.Services.AddEolentTestAuthentication(issuer);
builder.Services.AddSingleton<IIncomingWebhookRegistrations, Registrations>();
builder.Services.AddSingleton(outbox);
builder.Services.AddSingleton<IMailSender>(outbox);
builder.Services.AddCors(options => options.AddDefaultPolicy(policy => policy.WithOrigins("http://localhost:5173", "http://127.0.0.1:5173").AllowAnyHeader().AllowAnyMethod().WithExposedHeaders("ETag", "Location", "Retry-After")));

// The request path is not logged: the inbound-mail path and a print link are secrets-adjacent.
builder.Logging.AddFilter("Microsoft.AspNetCore.Hosting.Diagnostics", LogLevel.Warning);

var app = builder.Build();

app.UseEolentProblemDetails();
app.UseCors();
app.UseRouting();
app.UseAuthentication();
app.UseEolentAuthenticationCheck();
app.UseEolentTenancy();
app.UseEolentAuthorization();
app.MapEolentTenants();
app.MapEolentIdentity();
app.MapEolentLocalization();
app.MapEolentAudit();
app.MapEolentSettings();
app.MapEolentJobs();
app.MapEolentParties();
app.MapEolentCrm();
app.MapEolentHelpdesk();
app.MapEolentHelpdeskInboundMail(new NeutralInboundMailAdapter(), "sender");
app.MapGet("/dev/outbox", () => Results.Json(outbox.Sent.Select(static m => new { m.Key, m.Subject, m.To, m.Text })));
app.MapEolentOpenApi(options => options.Title = "Eolent IT service desk sample");

// `dotnet run -- --manifests=check` fails when the manifest of a module lists other operations than its endpoints declare.
if (args.FirstOrDefault(static a => a.StartsWith("--manifests=", StringComparison.Ordinal)) is { } mode)
{
    return ManifestTool.Run(mode["--manifests=".Length..], app);
}

// The sample creates its tables from the model, and only when asked to (EOLENT_SAMPLE_CREATE_SCHEMA=1): a real application owns migrations (docs/data-layer.md).
if (Environment.GetEnvironmentVariable("EOLENT_SAMPLE_CREATE_SCHEMA") != "1")
{
    Console.Error.WriteLine("EOLENT_SAMPLE_CREATE_SCHEMA is not 1: the schema is not created, it must exist already.");
}
else
{
    await using var scope = app.Services.CreateAsyncScope();
    var context = scope.ServiceProvider.GetRequiredService<ServiceDeskContext>();
    for (var attempt = 1; ; attempt++)
    {
        try
        {
            await context.Database.EnsureCreatedAsync();
            break;
        }
        catch (Exception exception) when (attempt < 30 && exception is not OperationCanceledException)
        {
            // The database may still be starting (a service container in CI).
            await Task.Delay(TimeSpan.FromSeconds(1));
        }
    }
}

await Development.EnsureTenantAsync(app.Services);
Development.WriteTokens(issuer);

await app.RunAsync();
return 0;
