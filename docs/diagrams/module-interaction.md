# Module interaction

```mermaid
flowchart TB
  subgraph Frontend["Frontend"]
    Shell["AppShell and navigation"]
    Pages["Dashboard, Calendar, Applications, Profile, Auth"]
    Context["AppContext"]
    Services["API client: auth, growth, platform, contest, application"]
    Shell --> Pages
    Pages <--> Context
    Pages --> Services
    Context --> Services
  end

  subgraph Backend["Backend"]
    Router["Express route registry"]
    Middleware["JWT, optional-auth, rate-limit middleware"]
    Controllers["API controllers"]
    PlatformServices["Platform and contest services"]
    Models["Mongoose models"]
    Router --> Middleware --> Controllers
    Controllers --> PlatformServices
    Controllers --> Models
  end

  Services --> Router
```
