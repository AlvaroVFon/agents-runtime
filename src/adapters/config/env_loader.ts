export function loadEnvFile(envOrPath?: string): void {
  let path: string
  if (!envOrPath) {
    path = '.env'
  } else if (envOrPath.startsWith('/') || envOrPath.startsWith('.')) {
    path = envOrPath
  } else {
    path = `.env.${envOrPath}`
  }

  try {
    process.loadEnvFile(path)
  } catch {
    // .env file is optional
  }
}
