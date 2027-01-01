// The agent account's sign-in to GitHub, for the commands the runtime runs itself (factory/decisions/FD-021.md).

/**
 * `run`, but a command whose environment carries GH_TOKEN gets the token `gh` holds for `login` at that moment. `gh`
 * renews a token that expires and the old one stops working at once, so none is kept (FD-021; run T0-171 pushed with the
 * one it read an hour before). `gh` gets no time limit here: one killed while it renews loses the sign-in
 * (https://github.com/cli/cli/blob/trunk/skills/gh/references/auth.md). When it gives no token, the command runs with the
 * one it came with, and its own failure says what is wrong.
 */
export function withFreshToken(run, login) {
  return async (command, args, options = {}) => {
    if (options.env?.GH_TOKEN === undefined) return run(command, args, options);
    const answer = await run('gh', ['auth', 'token', '--user', login]);
    const token = answer.code === 0 ? answer.stdout.trim() : '';
    return run(command, args, token ? { ...options, env: { ...options.env, GH_TOKEN: token } } : options);
  };
}
