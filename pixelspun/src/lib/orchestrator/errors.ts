/** Errors that must not be retried (bad input, missing records, policy refusals). */
export class NonRetryableError extends Error {}
