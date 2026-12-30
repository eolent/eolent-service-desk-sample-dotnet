using System;
using System.Threading;
using System.Threading.Tasks;
using Eolent.Kernel.AspNetCore;

namespace Eolent.Samples.ServiceDesk;

/// <summary>The one registration of the inbound-mail endpoint: the segment <c>northwind</c> in <c>/hooks/helpdesk/mail/northwind</c> is the tenant of the company.</summary>
internal sealed class Registrations : IIncomingWebhookRegistrations
{
    public Task<Guid?> FindTenantAsync(string endpoint, string segment, CancellationToken cancellationToken)
        => Task.FromResult<Guid?>(segment == Northwind.Slug ? Northwind.TenantId : null);
}
