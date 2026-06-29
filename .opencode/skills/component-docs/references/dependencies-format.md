# Dependencies Section Format

The `**Dependencies**` section in a component doc lists each dependency as a path to its core interface file:

```markdown
**Dependencies**:

- `@/core/model/model.interface.ts` (Model)
- `@/core/types/message.ts` (Message)
```

When a component has no dependencies, write the literal:

```markdown
**Dependencies**: None
```
