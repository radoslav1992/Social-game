/** A failed request. `status` is 0 when the server could not be reached at all. */
export class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
