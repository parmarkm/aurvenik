export function Credentials() {
  return <>
    <label className="workspace-label">New password
      <input className="workspace-control" name="password" type="password" autoComplete="new-password"
        aria-describedby="staff-length" required minLength={12} maxLength={256}/>
    </label>
    <p id="staff-length">Use at least 12 characters.</p>
    <label className="workspace-label">Confirm password
      <input className="workspace-control" name="repeat" type="password" autoComplete="new-password"
        required maxLength={256}/>
    </label>
  </>
}
