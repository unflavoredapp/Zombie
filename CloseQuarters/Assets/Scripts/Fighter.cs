using UnityEngine;

public class Fighter : MonoBehaviour
{
    public int team;
    public string callsign;
    public bool isPlayer;
    public float hp = 100f;
    public bool alive = true;
    public int kills;
    public int deaths;

    public Vector3 Eye => transform.position + Vector3.up * 1.55f;

    public void Hurt(float amount, Fighter from)
    {
        if (!alive) return;
        hp -= amount;
        if (hp > 0f) return;
        hp = 0f;
        alive = false;
        deaths += 1;
        if (from != null) from.kills += 1;
        MatchDirector.ReportKill(from, this);
        gameObject.SetActive(false);
    }

    public void Revive(Vector3 position, float yaw)
    {
        hp = 100f;
        alive = true;
        transform.SetPositionAndRotation(position, Quaternion.Euler(0f, yaw, 0f));
        gameObject.SetActive(true);
    }
}
