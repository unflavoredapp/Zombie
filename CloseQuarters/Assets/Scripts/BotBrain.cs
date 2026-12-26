using UnityEngine;

public class BotBrain : MonoBehaviour
{
    public Fighter fighter;
    public Gun gun;
    CharacterController body;
    float strafeSign = 1f;
    float nextStrafe;
    float nextShot;

    void Awake()
    {
        body = GetComponent<CharacterController>();
    }

    void Update()
    {
        if (fighter == null || !fighter.alive || MatchDirector.Over) return;
        gun.TickReload();
        if (gun.mag <= 0) gun.BeginReload();

        Fighter enemy = MatchDirector.NearestEnemy(fighter);
        if (enemy == null) return;

        Vector3 eye = fighter.Eye;
        Vector3 aim = enemy.Eye - eye;
        float dist = aim.magnitude;
        bool seen = false;
        if (dist < 28f && Physics.Raycast(eye, aim.normalized, out RaycastHit sight, dist, MatchDirector.SightMask, QueryTriggerInteraction.Ignore))
            seen = sight.collider.GetComponentInParent<Fighter>() == enemy;
        else if (dist < 28f) seen = true;

        Vector3 flat = enemy.transform.position - transform.position;
        flat.y = 0f;
        if (flat.sqrMagnitude > 0.01f)
            transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(flat), 8f * Time.deltaTime);

        if (Time.time > nextStrafe)
        {
            strafeSign = Random.value < 0.5f ? -1f : 1f;
            nextStrafe = Time.time + Random.Range(0.4f, 1.1f);
        }

        Vector3 move;
        if (!seen || dist > 11f) move = flat.normalized;
        else if (dist < 4.5f) move = -flat.normalized + transform.right * strafeSign;
        else move = transform.right * strafeSign + flat.normalized * 0.15f;

        if (move.sqrMagnitude > 1f) move.Normalize();
        if (Physics.Raycast(transform.position + Vector3.up * 0.6f, move, 0.8f, MatchDirector.SightMask))
            move = transform.right * strafeSign;
        body.SimpleMove(move * 3.6f);

        if (seen && dist < 22f && Time.time >= nextShot)
        {
            nextShot = Time.time + Random.Range(0.16f, 0.28f);
            gun.TryFire(eye, (enemy.Eye - eye).normalized, dist > 12f ? 0.045f : 0.028f);
        }
    }
}
