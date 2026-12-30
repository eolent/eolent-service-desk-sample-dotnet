# eolent-service-desk-sample-dotnet

**This is a sample, not for production.** Authentication is the kernel's test token issuer, mail stays in memory, and the data is invented.

An IT service desk for one department of a fictional company, **Northwind Works**, built on [Eolent](https://github.com/eolent/eolent): the kernel, the platform modules and the add-ons [Helpdesk](https://github.com/eolent/eolent-helpdesk-dotnet) and [CRM](https://github.com/eolent/eolent-crm-dotnet) (with Parties), all from their **released NuGet packages**, exactly as a customer's application would use them. It is the backend of `eolent-service-desk-sample-react` and the starting point for an agent that builds a desk for another department.

Employees write to `it@northwind.example` or use the portal; the service desk answers, from articles where it can; the head of IT reads the reports. The people are Ana Veselá and Boris Hrubý (requesters), Cecilie Nováková and Daniel Kovář (agents) and Eva Marková (head of IT).

## Run it

```bash
docker run -d -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=eolent_service_desk -p 5432:5432 postgres:17-alpine
EOLENT_SAMPLE_CREATE_SCHEMA=1 EOLENT_SAMPLE_TOKENS_FILE=tokens.env \
  Parties__TombstoneSecret=local ASPNETCORE_URLS=http://localhost:8080 \
  dotnet run --project src/Eolent.Samples.ServiceDesk
```

`EOLENT_SAMPLE_CONNECTION` sets the connection string; `tokens.env` receives one test token per person (`EOLENT_TOKEN_ANA`, `EOLENT_TOKEN_EVA`, ...), valid for a week. Mail the modules send is kept in memory and shown at `GET /dev/outbox`.

## What CI checks

- the host builds from the released packages and the manifest operations of its modules match their code;
- it starts on a real PostgreSQL, and its OpenAPI description equals `openapi/service-desk.v1.json`, the file the frontend generates its types from (`node scripts/openapi-golden.mjs update` rewrites it).

Versions of the kernel and of each add-on are set in `Directory.Packages.props`.

## Licence

Apache-2.0. See [LICENSE](LICENSE).
