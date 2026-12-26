using System.Collections.Generic;
using UnityEngine;

public class MatchDirector : MonoBehaviour
{
    public static MatchDirector Instance;
    public static int SightMask;
    public static bool Over;

    public readonly List<Fighter> fighters = new List<Fighter>();
    public int blueScore;
    public int redScore;
    public int winScore = 25;
    public string feed = "";
    float feedUntil;

    readonly Dictionary<Fighter, float> respawnAt = new Dictionary<Fighter, float>();

    void Awake()
    {
        Instance = this;
        SightMask = LayerMask.GetMask("Default");
    }

    public static void ReportKill(Fighter from, Fighter victim)
    {
        if (Instance == null || victim == null) return;
        if (victim.team == 0) Instance.redScore += 1;
        else Instance.blueScore += 1;
        string killer = from != null ? from.callsign : "World";
        Instance.feed = killer + "  dropped  " + victim.callsign;
        Instance.feedUntil = Time.time + 3f;
        Instance.respawnAt[victim] = Time.time + 3f;
        if (Instance.blueScore >= Instance.winScore || Instance.redScore >= Instance.winScore) Over = true;
    }

    public static Fighter NearestEnemy(Fighter self)
    {
        Fighter best = null;
        float bestD = 999f;
        foreach (Fighter other in Instance.fighters)
        {
            if (other == null || !other.alive || other.team == self.team) continue;
            float d = Vector3.Distance(self.transform.position, other.transform.position);
            if (d < bestD)
            {
                bestD = d;
                best = other;
            }
        }
        return best;
    }

    void Update()
    {
        if (Time.time > feedUntil) feed = "";
        if (Over) return;
        foreach (Fighter fighter in fighters)
        {
            if (fighter == null || fighter.alive) continue;
            if (!respawnAt.TryGetValue(fighter, out float when) || Time.time < when) continue;
            Vector3 spot = ArenaBuilder.Spawn(fighter.team, fighter.isPlayer ? 0 : Random.Range(0, 4));
            float yaw = fighter.team == 0 ? 0f : 180f;
            fighter.Revive(spot, yaw);
            Gun gun = fighter.GetComponent<Gun>();
            if (gun != null)
            {
                gun.mag = 30;
                gun.reserve = 90;
                gun.reloading = false;
            }
            respawnAt.Remove(fighter);
        }
    }

    void OnGUI()
    {
        GUI.color = Color.white;
        GUI.Label(new Rect(16, 12, 420, 24), "CLOSE QUARTERS    BLUE " + blueScore + "    RED " + redScore);
        Fighter player = fighters.Find(f => f != null && f.isPlayer);
        if (player != null)
        {
            Gun gun = player.GetComponent<Gun>();
            string ammo = gun == null ? "" : (gun.reloading ? "RELOADING" : gun.mag + " / " + gun.reserve);
            GUI.Label(new Rect(16, Screen.height - 48, 420, 24), (player.alive ? "HP " + Mathf.CeilToInt(player.hp) : "DOWN") + "    " + ammo);
        }
        if (!string.IsNullOrEmpty(feed)) GUI.Label(new Rect(16, 36, 520, 24), feed);
        GUI.Label(new Rect(Screen.width * 0.5f - 6, Screen.height * 0.5f - 10, 20, 20), "+");
        GUI.Label(new Rect(16, Screen.height - 24, 640, 20), "WASD move, mouse look, click fire, R reload, Shift sprint. First to 25.");
        if (Over)
        {
            string winner = blueScore > redScore ? "BLUE WINS" : "RED WINS";
            GUI.Label(new Rect(Screen.width * 0.5f - 60, Screen.height * 0.5f - 40, 200, 30), winner);
        }
    }
}
