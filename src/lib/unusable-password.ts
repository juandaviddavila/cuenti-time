/**
 * `User.password` is still required by the database, but nobody signs in with a
 * password: this value is not a bcrypt hash, so no password ever matches it.
 */
export const UNUSABLE_PASSWORD = "!";
