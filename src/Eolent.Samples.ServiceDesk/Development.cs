using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using Eolent.Kernel.Testing;
using Eolent.Tenants.Application;
using Microsoft.Extensions.DependencyInjection;

namespace Eolent.Samples.ServiceDesk;

/// <summary>Everything that makes the host runnable without an identity provider and none of it fit for production: the tenant of the company, the five people with their roles, and their test tokens.</summary>
internal static class Development
{
    /// <summary>Makes sure the tenant exists, through the same use case as the API. Call it after the schema exists. It is idempotent.</summary>
    public static async Task EnsureTenantAsync(IServiceProvider services)
    {
        await using var scope = services.CreateAsyncScope();
        await scope.ServiceProvider.GetRequiredService<TenantProvisioner>().EnsureAsync(Northwind.TenantId, Northwind.Slug, Northwind.Name, null, CancellationToken.None);
    }

    /// <summary>The settings of the identity module: the test issuer passes as it is, and the five people are seeded with the permissions of their role.</summary>
    public static IReadOnlyDictionary<string, string?> IdentitySettings()
        => IdentitySeedSettings.Build([.. Northwind.People.Select(static p => (p.Principal, p.Email, p.Administrator, (IReadOnlyCollection<string>)p.Permissions))]);

    /// <summary>Writes the tokens of the people as <c>NAME=token</c> lines when the environment asks for it (a week of validity).</summary>
    public static void WriteTokens(TestTokenIssuer issuer)
    {
        var path = Environment.GetEnvironmentVariable("EOLENT_SAMPLE_TOKENS_FILE");
        if (string.IsNullOrEmpty(path))
        {
            return;
        }

        File.WriteAllLines(path, Northwind.People.Select(p => $"EOLENT_TOKEN_{p.Key}={issuer.Issue(p.Principal, TimeSpan.FromDays(7))}"));
    }
}
