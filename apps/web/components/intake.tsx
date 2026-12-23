/** The optional questions before a plan starts, shared by New project and a project that has no plan yet. */
export function IntakeFields() {
  const wide = { width: "100%" };
  return (
    <>
      <p className="mute">All optional. Write "you choose" where onplan should decide.</p>
      <fieldset>
        <legend>Users</legend>
        <p><label>Who they are<br /><input name="users_who" style={wide} /></label></p>
        <p><label>How many<br /><input name="users_how_many" style={wide} /></label></p>
        <p><label>How technical<br /><input name="users_technical" style={wide} /></label></p>
      </fieldset>
      <p><label>Must have<br /><textarea name="must_have" rows={2} style={wide} /></label></p>
      <p><label>Must not have<br /><textarea name="must_not_have" rows={2} style={wide} /></label></p>
      <fieldset>
        <legend>Stack</legend>
        <p><label>Language<br /><input name="stack_language" placeholder="you choose" style={wide} /></label></p>
        <p><label>Framework<br /><input name="stack_framework" placeholder="you choose" style={wide} /></label></p>
        <p><label>Database<br /><input name="stack_database" placeholder="you choose" style={wide} /></label></p>
      </fieldset>
      <p><label>Hosting (where it runs)<br /><input name="hosting" placeholder="you choose" style={wide} /></label></p>
      <fieldset>
        <legend>Budget</legend>
        <p><label>Hosting per month<br /><input name="budget_hosting" style={wide} /></label></p>
        <p><label>AI per month (when the idea uses AI)<br /><input name="budget_ai" style={wide} /></label></p>
      </fieldset>
      <p><label>Look and feel: references as text ("like X")<br /><textarea name="look_references" rows={2} style={wide} /></label></p>
      <p><label>Look and feel images (PNG, JPEG or WebP; up to 5, 2 MB each, 8 MB total)<br /><input type="file" name="images" accept="image/png,image/jpeg,image/webp" multiple /></label></p>
    </>
  );
}
