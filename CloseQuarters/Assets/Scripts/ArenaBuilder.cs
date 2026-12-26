using UnityEngine;

public class ArenaBuilder : MonoBehaviour
{
    static readonly Vector3[] BlueSpawns =
    {
        new Vector3(-10f, 0.1f, -8f),
        new Vector3(-12f, 0.1f, -6f),
        new Vector3(-8f, 0.1f, -6f),
        new Vector3(-10f, 0.1f, -4f),
    };

    static readonly Vector3[] RedSpawns =
    {
        new Vector3(10f, 0.1f, 8f),
        new Vector3(12f, 0.1f, 6f),
        new Vector3(8f, 0.1f, 6f),
        new Vector3(10f, 0.1f, 4f),
    };

    public static Vector3 Spawn(int team, int slot)
    {
        Vector3[] spots = team == 0 ? BlueSpawns : RedSpawns;
        return spots[Mathf.Clamp(slot, 0, spots.Length - 1)];
    }

    void Awake()
    {
        BuildMap();
        MatchDirector match = gameObject.AddComponent<MatchDirector>();
        SpawnTeam(match, 0, true);
        SpawnTeam(match, 1, false);
        RenderSettings.ambientLight = new Color(0.35f, 0.36f, 0.38f);
    }

    void BuildMap()
    {
        MakeBox("Floor", new Vector3(0f, -0.25f, 0f), new Vector3(28f, 0.5f, 22f), new Color(0.22f, 0.22f, 0.23f));
        MakeBox("Ceiling", new Vector3(0f, 4.2f, 0f), new Vector3(28f, 0.3f, 22f), new Color(0.16f, 0.16f, 0.17f));
        MakeBox("WallN", new Vector3(0f, 2f, 11f), new Vector3(28f, 4f, 0.4f), new Color(0.32f, 0.3f, 0.28f));
        MakeBox("WallS", new Vector3(0f, 2f, -11f), new Vector3(28f, 4f, 0.4f), new Color(0.32f, 0.3f, 0.28f));
        MakeBox("WallE", new Vector3(14f, 2f, 0f), new Vector3(0.4f, 4f, 22f), new Color(0.3f, 0.29f, 0.27f));
        MakeBox("WallW", new Vector3(-14f, 2f, 0f), new Vector3(0.4f, 4f, 22f), new Color(0.3f, 0.29f, 0.27f));

        MakeBox("MidWallA", new Vector3(-3.2f, 1.5f, 0f), new Vector3(0.4f, 3f, 8f), new Color(0.38f, 0.34f, 0.3f));
        MakeBox("MidWallB", new Vector3(3.2f, 1.5f, 0f), new Vector3(0.4f, 3f, 8f), new Color(0.38f, 0.34f, 0.3f));
        MakeBox("LaneCoverL", new Vector3(-8f, 0.7f, 2f), new Vector3(2.2f, 1.4f, 1.2f), new Color(0.45f, 0.32f, 0.2f));
        MakeBox("LaneCoverR", new Vector3(8f, 0.7f, -2f), new Vector3(2.2f, 1.4f, 1.2f), new Color(0.45f, 0.32f, 0.2f));
        MakeBox("CrateA", new Vector3(-2f, 0.6f, 6f), new Vector3(1.4f, 1.2f, 1.4f), new Color(0.4f, 0.28f, 0.18f));
        MakeBox("CrateB", new Vector3(2f, 0.6f, -6f), new Vector3(1.4f, 1.2f, 1.4f), new Color(0.4f, 0.28f, 0.18f));
        MakeBox("BlueRoom", new Vector3(-10f, 1.5f, -1.5f), new Vector3(6f, 3f, 0.35f), new Color(0.25f, 0.32f, 0.42f));
        MakeBox("RedRoom", new Vector3(10f, 1.5f, 1.5f), new Vector3(6f, 3f, 0.35f), new Color(0.42f, 0.24f, 0.22f));

        GameObject lightGo = new GameObject("Sun");
        Light light = lightGo.AddComponent<Light>();
        light.type = LightType.Directional;
        light.intensity = 1.05f;
        lightGo.transform.rotation = Quaternion.Euler(50f, -30f, 0f);
    }

    static void MakeBox(string name, Vector3 pos, Vector3 scale, Color color)
    {
        GameObject box = GameObject.CreatePrimitive(PrimitiveType.Cube);
        box.name = name;
        box.transform.position = pos;
        box.transform.localScale = scale;
        Renderer renderer = box.GetComponent<Renderer>();
        renderer.material = new Material(Shader.Find("Standard"));
        renderer.material.color = color;
    }

    void SpawnTeam(MatchDirector match, int team, bool includePlayer)
    {
        string[] names = team == 0
            ? new[] { "You", "Knox", "Vale", "Rook" }
            : new[] { "Joss", "Bex", "Tarn", "Kade" };
        for (int i = 0; i < 4; i++)
        {
            bool player = includePlayer && i == 0;
            GameObject go = new GameObject(names[i]);
            go.transform.position = Spawn(team, i);
            go.transform.rotation = Quaternion.Euler(0f, team == 0 ? 0f : 180f, 0f);

            CharacterController body = go.AddComponent<CharacterController>();
            body.height = 1.8f;
            body.radius = 0.32f;
            body.center = new Vector3(0f, 0.9f, 0f);

            Fighter fighter = go.AddComponent<Fighter>();
            fighter.team = team;
            fighter.callsign = names[i];
            fighter.isPlayer = player;

            Gun gun = go.AddComponent<Gun>();
            gun.owner = fighter;

            GameObject visual = GameObject.CreatePrimitive(PrimitiveType.Capsule);
            visual.name = "Body";
            visual.transform.SetParent(go.transform, false);
            visual.transform.localPosition = new Vector3(0f, 0.9f, 0f);
            visual.transform.localScale = new Vector3(0.7f, 0.9f, 0.7f);
            Object.Destroy(visual.GetComponent<Collider>());
            visual.GetComponent<Renderer>().material = new Material(Shader.Find("Standard"));
            visual.GetComponent<Renderer>().material.color = team == 0 ? new Color(0.25f, 0.45f, 0.85f) : new Color(0.8f, 0.25f, 0.22f);

            CapsuleCollider hit = go.AddComponent<CapsuleCollider>();
            hit.height = 1.8f;
            hit.radius = 0.34f;
            hit.center = new Vector3(0f, 0.9f, 0f);

            if (player)
            {
                visual.SetActive(false);
                GameObject camGo = new GameObject("Camera");
                camGo.transform.SetParent(go.transform, false);
                camGo.transform.localPosition = new Vector3(0f, 1.55f, 0f);
                Camera cam = camGo.AddComponent<Camera>();
                cam.nearClipPlane = 0.05f;
                camGo.AddComponent<AudioListener>();
                PlayerMotor motor = go.AddComponent<PlayerMotor>();
                motor.fighter = fighter;
                motor.gun = gun;
                motor.cam = camGo.transform;
                motor.yaw = 0f;
            }
            else
            {
                BotBrain brain = go.AddComponent<BotBrain>();
                brain.fighter = fighter;
                brain.gun = gun;
            }

            match.fighters.Add(fighter);
        }
    }
}
