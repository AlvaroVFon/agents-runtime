export enum ToolName {
  BASH = 'bash',
  READ_FILE = 'read_file',
  WRITE_FILE = 'write_file',
  LIST_DIR = 'list_dir',
  GREP = 'grep',
  PUSH_IDENTITY = 'push_identity',
  POP_IDENTITY = 'pop_identity',
  LOAD_IDENTITY_SECTION = 'load_identity_section',
  DELEGATE_AGENT = 'delegate_agent',
}

export enum ToolDescription {
  BASH = 'Execute bash commands in the system shell.',
  READ_FILE = 'Read the contents of a file from the filesystem.',
  WRITE_FILE = 'Write data to a file in the filesystem.',
  LIST_DIR = 'List the contents of a directory in the filesystem.',
  GREP = 'Search file contents for a pattern using regex.',
  PUSH_IDENTITY = "Push a reasoning identity onto the stack. The identity becomes active and its reasoning frameworks are injected into the system prompt. Call with {name: '<identity>'} to push. Call with {} to list available identities.",
  POP_IDENTITY = 'Pop the active reasoning identity from the stack. Returns to the previous identity, or to base reasoning if none remain.',
  LOAD_IDENTITY_SECTION = "Load a specific section of an identity (e.g. 'principles', 'anti-patterns', 'examples'). Returns the markdown content of all files in that section. Use this to dive deeper into the assumed identity when a specific problem maps to that section.",
  DELEGATE_AGENT = "Delegate a subtask to a specialist agent. Use this when a task requires a different agent's expertise. The target agent will execute the task and return results.",
}
