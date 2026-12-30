# AGENTS.md

Guidance for AI coding agents (and humans) working in this repository.

## What this repository is

A sample application on the released Eolent packages: the IT service desk of one department (`src/Eolent.Samples.ServiceDesk`): the Helpdesk and CRM add-ons with Parties, files, jobs and settings. It is the backend of `eolent-service-desk-sample-react`. It is an application, not a package: nothing here is published, and it must use only what a customer's application could use (released NuGet packages, no project references to the kernel or the add-ons). The plan is [SERVICE-DESK-SAMPLE-PLAN.md](https://github.com/eolent/strategy/blob/main/SERVICE-DESK-SAMPLE-PLAN.md).

## Layout

```
src/Eolent.Samples.ServiceDesk/   the host (Program.cs, Development.cs and Northwind.cs: the company, its people and their tokens, DevOutbox.cs: the mail sender in memory)
openapi/service-desk.v1.json      golden copy of the host's OpenAPI description; the React sample takes its copy from here
scripts/                          openapi-golden.mjs (check|update)
Directory.Packages.props          every package version, only here: the kernel (one version) and each add-on
```

## Rules

1. Warnings are errors; formatting follows `.editorconfig` (`dotnet format` before pushing).
2. A new NuGet dependency must be permissive (hub ADR 0005); `allowed-licenses.json` is the list.
3. Sign off every commit (`git commit -s`).
4. After a change of an endpoint, a module version or a package version, start the host (see README) and run `node scripts/openapi-golden.mjs update`; commit the golden file with the change.
5. Never commit secrets or personal data. Everything here is invented: names, the company Northwind Works, the domain `northwind.example`.
6. Use only released packages and only what the released versions do; a feature that is not released yet waits for its release (plan, SDQ3).

## Checks before proposing a change

```bash
dotnet restore --locked-mode && dotnet build --no-restore -c Release
dotnet run --no-build -c Release --project src/Eolent.Samples.ServiceDesk -- --manifests=check
dotnet format Eolent.ServiceDeskSample.sln --verify-no-changes
```
