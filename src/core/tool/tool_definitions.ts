export enum ToolName {
  BASH = 'bash',
  READ_FILE = 'read_file',
  WRITE_FILE = 'write_file',
  LIST_DIR = 'list_dir',
  GREP = 'grep',
}

export enum ToolDescription {
  BASH = 'Execute bash commands in the system shell.',
  READ_FILE = 'Read the contents of a file from the filesystem.',
  WRITE_FILE = 'Write data to a file in the filesystem.',
  LIST_DIR = 'List the contents of a directory in the filesystem.',
  GREP = 'Search file contents for a pattern using regex.',
}
