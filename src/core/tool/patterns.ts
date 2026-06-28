export interface GuardrailPattern {
  regex: RegExp
  message: string
}

export const DESTRUCTIVE_BASH_PATTERNS: GuardrailPattern[] = [
  {
    regex: /\brm\s+-rf\s+\/\s*$|\brm\s+-rf\s+\/[*?]/,
    message: 'Recursive force removal from root is blocked',
  },
  {
    regex: /\bmkfs\b|\bmkswap\b|\bfdisk\b|\b parted\b/,
    message: 'Filesystem operations are blocked',
  },
  { regex: /\bdd\s+if=/, message: 'dd operations writing to devices are blocked' },
  {
    regex: /\bwget\s+(https?:\/\/)?(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/,
    message: 'Downloads to private IPs are blocked',
  },
  {
    regex: /\bcurl\s+(https?:\/\/)?(127\.|10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/,
    message: 'Requests to private IPs are blocked',
  },
  { regex: /:\s*\(\s*\)\s*\{/, message: 'Fork bombs are blocked' },
  {
    regex: /\bchmod\s+-R\s+0{3,4}\s+\//,
    message: 'Recursive permission removal from root is blocked',
  },
  {
    regex: /\b\/dev\/(sda|nvme|mmc|hd[a-z])/,
    message: 'Direct writes to block devices are blocked',
  },
]

export const BLOCKED_SYSTEM_PREFIXES: string[] = [
  '/etc/',
  '/usr/',
  '/boot/',
  '/dev/',
  '/proc/',
  '/sys/',
  '/var/lib/',
  '/opt/',
]

export const HIDDEN_DIRS: string[] = [
  'node_modules',
  '.git',
  '.next',
  'dist',
  'build',
  '.cache',
  'coverage',
  '.nyc_output',
  '.vscode',
  '.idea',
]

export const SENSITIVE_FILE_PATTERNS: GuardrailPattern[] = [
  { regex: /\.pem$/, message: 'Private key files (.pem) are protected' },
  { regex: /\.key$/, message: 'Key files are protected' },
  { regex: /id_rsa/, message: 'SSH key files are protected' },
  { regex: /\.env$/, message: 'Environment files (.env) are protected' },
  { regex: /\/\.git\//, message: '.git directory is protected' },
]
