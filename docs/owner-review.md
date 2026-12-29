# Owner review release gate

Review only. Base 4325696. No release, identity assignment or publication is implied by this patch.

## Before release

1. Reconcile main. From the approved operator connection verify the project, the existing quest_access implementation, edition/report columns, reviewer membership and table/function grants. Compare with 20261230120000_quest_sharing.sql. Stop on drift. Verify a protected database backup and export the moderation definitions, policies and current edition codes, states and timestamps to restricted storage. Record the five pending revision codes and counts privately. Do not export answers or credentials to the browser logs.
2. Rehearse on a disposable copy. Run node scripts/owner-review.test.mjs and node scripts/quest-sharing.test.mjs. Confirm the approved owner UUID independently against Supabase Auth and the existing reviewer row, including email confirmation. Do not infer identity from a display name, email string, editable metadata or the first reviewer. No production identity is embedded in this patch.
3. Only after explicit approval, pause review and editing briefly. Apply only supabase/migrations/20270110120000_owner_review.sql in a single transaction with its lock timeout. Do not run unrelated pending migrations. No edits, grants to users or publication occur during migration. Check anonymous denial and authenticated non-admin denial. Deploy the reviewed UI on the reconciled main. The owner path is disabled until designation.
4. With specific assignment approval, run the following as a database operator with $1 bound to the independently verified UUID. Require exactly one returned row, otherwise roll back. No client API can assign this role.

```sql
begin;
insert into quest_private.owner_admin(member)
select r.member from quest_private.reviewers r
join auth.users u on u.id=r.member
where r.member=$1::uuid and u.email_confirmed_at is not null
returning member;
-- Commit only after verifying one exact match.
```

5. Verify /library → Admin Review → My submissions. Compare all pending codes and counts with the baseline, then test ordinary reviewer and anonymous visibility without publishing. Resume editing. A separate decision is required for each publication. A prior pending edition is a frozen submission, not a live draft. Its pre-migration edit history cannot be reconstructed. Inspect every preview and resubmit if it differs from the intended quiz.
6. Confirmed self-publication logs the authenticated actor, owner, quiz, immutable edition UUID, title, decision, time and reason in one transaction. This mirrors existing approval replacement behavior for that quiz, revoking older active editions including links and class assignments. Other drafts stay private. Pending requests are invalidated on any changed quiz JSON, including metadata, for all authors. Existing public snapshots stay unchanged until a new review. Unresolved public reports require independent moderation. History shows owner approvals only, not historic independent decisions. Existing moderator permissions are unchanged.

## Rollback

Stop review traffic. As operator delete only the designation with a bound UUID, `delete from quest_private.owner_admin where member=$1::uuid returning member;`. Verify eligibility is false. Restore the previous frontend or revert just this patch on current main. Apply supabase/rollback/20270110120000_owner_review.sql transactionally as a compensating migration. Verify the prior queue, private access, report handling and denial of self-approval. Keep owner_review_log private and intact. Reinstall would need a forward migration accounting for this retained table. No rollback restores obsolete pending submissions or reverses real moderation decisions. Use independent review for any takedown and request fresh submissions where needed.
