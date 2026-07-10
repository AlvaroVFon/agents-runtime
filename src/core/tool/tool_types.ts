export enum ToolName {
  BASH = 'bash',
  READ_FILE = 'read_file',
  WRITE_FILE = 'write_file',
  LIST_DIR = 'list_dir',
  GREP = 'grep',
  ASSUME_IDENTITY = 'assume_identity',
  LOAD_IDENTITY_SECTION = 'load_identity_section',
  DELEGATE_AGENT = 'delegate_agent',
}

export enum ToolDescription {
  BASH = 'Execute bash commands in the system shell.',
  READ_FILE = 'Read the contents of a file from the filesystem.',
  WRITE_FILE = 'Write data to a file in the filesystem.',
  LIST_DIR = 'List the contents of a directory in the filesystem.',
  GREP = 'Search file contents for a pattern using regex.',
  ASSUME_IDENTITY = "Load a reasoning identity profile. The agent operates under this identity for the rest of the session. The profile provides principles, anti-patterns, and examples that the agent can load on-demand via load_identity_section. Call with {name: '<identity>'} to assume an identity. Call with {} to list available identities.",
  LOAD_IDENTITY_SECTION = "Load a specific section of an identity (e.g. 'principles', 'anti-patterns', 'examples'). Returns the markdown content of all files in that section. Use this to dive deeper into the assumed identity when a specific problem maps to that section.",
  DELEGATE_AGENT = "Delegate a subtask to a specialist agent. Use this when a task requires a different agent's expertise. The target agent will execute the task and return results.",
}
