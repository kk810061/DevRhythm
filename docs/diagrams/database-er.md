# Database entity relationships

```mermaid
erDiagram
  USER ||--o{ GROWTH_LOG : records

  USER {
    ObjectId id
    string name
    string email
    string profileImage
    object platformHandles
  }
  GROWTH_LOG {
    ObjectId userId
    string date
    string platform
    number problemsSolved
    string notes
  }
```

`GrowthLog.userId` references `User`.
