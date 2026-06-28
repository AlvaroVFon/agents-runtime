# ConsoleEventSubscriber

**Responsibility**: Logs every emitted event to stdout with a formatted label and timestamp.

**Role in the system**: Gives the operator real-time visibility into what's happening during execution. Subscribes to all 8 emitted event types and prints them with indentation that suggests nesting (model inside agent step, tool inside model call). Each line includes `[HH:MM:SS]` from the event metadata timestamp.
