export async function* mapAsyncIterable<T, U>(
  iterable: AsyncIterable<T> | Promise<AsyncIterable<T>>,
  fn: (item: T) => U,
): AsyncIterable<U> {
  const resolved = iterable instanceof Promise ? await iterable : iterable
  for await (const item of resolved) {
    yield fn(item)
  }
}
