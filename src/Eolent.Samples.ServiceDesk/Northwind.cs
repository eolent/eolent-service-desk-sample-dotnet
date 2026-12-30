using System;
using System.Collections.Generic;
using Eolent.Kernel.Testing;

namespace Eolent.Samples.ServiceDesk;

/// <summary>The fictional company of the sample and its people. Every name, address and id is invented; the domain is <c>northwind.example</c>.</summary>
internal static class Northwind
{
    public const string Slug = "northwind";
    public const string Name = "Northwind Works";
    public const string Domain = "northwind.example";

    /// <summary>The address people write to; it is the support address of the tenant.</summary>
    public const string SupportAddress = "it@northwind.example";

    public static readonly Guid TenantId = Guid.Parse("4e1d0a52-7a3c-4d2e-9b1f-2c5a7e8d9f01");

    /// <summary>The five people of the sample: a name, an e-mail address, the token name, and the permissions of the person's role.</summary>
    public sealed record Person(string Key, string Name, string Email, Guid Id, bool Administrator, string[] Permissions)
    {
        public TestPrincipal Principal => new(Key, Id, TenantId);
    }

    private static readonly string[] Requester = ["Helpdesk.Requester"];

    private static readonly string[] Agent =
    [
        "Helpdesk.Tickets", "Helpdesk.Tickets.Read", "Helpdesk.Tickets.Create", "Helpdesk.Tickets.Update", "Helpdesk.Tickets.Reply", "Helpdesk.Tickets.Merge",
        "Helpdesk.Time.Manage", "Helpdesk.Articles", "Helpdesk.Views.Manage",
        // Saved replies are rendered by the CRM for the agent who inserts one.
        "Crm.Email", "Crm.Email.Send",
    ];

    private static readonly string[] Head =
    [
        .. Agent,
        "Helpdesk.Options", "Helpdesk.Options.Manage", "Helpdesk.Teams", "Helpdesk.Teams.Manage", "Helpdesk.Rules.Manage", "Helpdesk.Replies.Manage",
        "Helpdesk.Articles.Manage", "Helpdesk.Reports.Read", "Helpdesk.Erase",
    ];

    public static readonly Person Ana = new("ANA", "Ana Veselá", "ana@northwind.example", Guid.Parse("a1000000-0000-4000-8000-000000000001"), false, Requester);
    public static readonly Person Boris = new("BORIS", "Boris Hrubý", "boris@northwind.example", Guid.Parse("a1000000-0000-4000-8000-000000000002"), false, Requester);
    public static readonly Person Cecilie = new("CECILIE", "Cecilie Nováková", "cecilie@northwind.example", Guid.Parse("a1000000-0000-4000-8000-000000000003"), false, Agent);
    public static readonly Person Daniel = new("DANIEL", "Daniel Kovář", "daniel@northwind.example", Guid.Parse("a1000000-0000-4000-8000-000000000004"), false, Agent);
    public static readonly Person Eva = new("EVA", "Eva Marková", "eva@northwind.example", Guid.Parse("a1000000-0000-4000-8000-000000000005"), true, Head);

    public static IReadOnlyList<Person> People { get; } = [Ana, Boris, Cecilie, Daniel, Eva];
}
