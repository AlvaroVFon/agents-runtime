# Example: Choosing a State Management Approach for a React App

A worked example of tradeoff analysis applied to a real decision.

## Context

Internal dashboard application, ~30 screens, 3 frontend developers,
expected 50 internal users, 100 req/s peak. Need to add a new
real-time view of job queue status.

## The decision

How to handle client-side state for the new real-time view, given
that the rest of the app uses Redux.

## Options

1. **Redux + RTK Query** — consistent with the rest of the app. WebSocket integration via middleware.
2. **Zustand** — simpler API, less boilerplate, smaller bundle. WebSocket integration via store actions.
3. **React Query + local state** — treat server state as a separate concern, use React Query for it. Local component state for UI.

## Axes (the NFRs that matter)

- **Consistency with existing code** — high weight. The team knows Redux.
- **Real-time data freshness** — must reflect updates within 1 second.
- **Bundle size** — low weight. Internal tool, not user-facing.
- **Developer experience** — high weight. Team velocity matters.
- **Boilerplate cost** — medium weight. We have 30 screens.

## Scoring

| Option              | Consistency | Real-time | Bundle | DX  | Boilerplate | Total |
| ------------------- | ----------- | --------- | ------ | --- | ----------- | ----- |
| Redux + RTK Query   | 5           | 4         | 3      | 3   | 2           | 17    |
| Zustand             | 2           | 4         | 5      | 5   | 5           | 21    |
| React Query + local | 3           | 5         | 5      | 4   | 4           | 21    |

## Decision: React Query + local state

Why: the real-time requirement is naturally a server-state problem,
not a client-state problem. React Query is purpose-built for it, with
WebSocket support and cache invalidation. Redux was overkill even
before — this is the moment to introduce a better tool, and we do it
incrementally (one screen at a time) rather than rewriting.

## Cost given up

- We will have TWO state management approaches in the codebase. New
  developers will need to learn both. This is a real cost.
- Some screens will mix patterns (Redux for global UI state, React
  Query for server state). This is a real cost.

## Review trigger

When we add the 4th real-time view. At that point, the cost of having
two patterns in the codebase is well understood, and we can make an
informed decision about whether to migrate Redux screens to React
Query (probably yes) or double down on Redux (probably no).

## What the wrong decision would have looked like

- **"Just use Redux because we already have it"** — ignores the real-time requirement being server-state, not client-state.
- **"Use Zustand for everything"** — underestimates the cost of having three state management approaches in the codebase.
- **"Build a custom WebSocket manager"** — solves a problem React Query already solves, badly.

The discipline is not in the choice. The discipline is in _articulating
the cost given up_ and _setting a review trigger_.
