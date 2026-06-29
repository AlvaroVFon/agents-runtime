# Assets

This directory holds visual assets for the README and documentation.

## Demo recording

To regenerate the demo GIF referenced from `README.md`:

```bash
# Install tooling (macOS)
brew install asciinema agg

# Record a session running the demo task against a local Ollama model
asciinema rec docs/assets/demo.cast

# Convert the .cast to a .gif
agg docs/assets/demo.cast docs/assets/demo.gif
```

The recording should show the CLI in action: the `pnpm start` invocation,
the identity catalog being presented to the agent, the agent calling
`assume_identity`, and the final result with the reasoning frameworks
applied.

If you record against a real LLM, scrub the recording to under 30
seconds to keep the README scannable.
