using UnityEngine;

public class Gun : MonoBehaviour
{
    public Fighter owner;
    public int mag = 30;
    public int reserve = 90;
    public float damage = 22f;
    public float headDamage = 48f;
    public float range = 42f;
    public float fireDelay = 0.11f;
    public float reloadTime = 1.5f;

    float nextShot;
    float reloadDone;
    public bool reloading;

    public void TickReload()
    {
        if (!reloading || Time.time < reloadDone) return;
        int need = 30 - mag;
        int take = Mathf.Min(need, reserve);
        mag += take;
        reserve -= take;
        reloading = false;
    }

    public void BeginReload()
    {
        if (reloading || mag >= 30 || reserve <= 0) return;
        reloading = true;
        reloadDone = Time.time + reloadTime;
    }

    public bool TryFire(Vector3 origin, Vector3 direction, float spread)
    {
        TickReload();
        if (reloading || mag <= 0 || Time.time < nextShot) return false;
        mag -= 1;
        nextShot = Time.time + fireDelay;
        Vector3 dir = (direction + Random.insideUnitSphere * spread).normalized;
        RaycastHit[] hits = Physics.RaycastAll(origin, dir, range, ~0, QueryTriggerInteraction.Ignore);
        System.Array.Sort(hits, (a, b) => a.distance.CompareTo(b.distance));
        RaycastHit hit = default;
        bool found = false;
        foreach (RaycastHit candidate in hits)
        {
            Fighter who = candidate.collider.GetComponentInParent<Fighter>();
            if (who == owner) continue;
            hit = candidate;
            found = true;
            break;
        }
        if (!found) return true;
        Fighter victim = hit.collider.GetComponentInParent<Fighter>();
        if (victim == null || !victim.alive || victim.team == owner.team) return true;
        bool head = hit.point.y > victim.transform.position.y + 1.35f;
        victim.Hurt(head ? headDamage : damage, owner);
        return true;
    }
}
