using UnityEngine;

public class PlayerMotor : MonoBehaviour
{
    public Fighter fighter;
    public Gun gun;
    public Transform cam;
    public float yaw;
    public float pitch;
    CharacterController body;

    void Awake()
    {
        body = GetComponent<CharacterController>();
    }

    void Update()
    {
        if (fighter == null || !fighter.alive) return;
        if (Cursor.lockState != CursorLockMode.Locked && Input.GetMouseButtonDown(0))
        {
            Cursor.lockState = CursorLockMode.Locked;
            Cursor.visible = false;
        }
        if (Input.GetKeyDown(KeyCode.Escape))
        {
            Cursor.lockState = CursorLockMode.None;
            Cursor.visible = true;
        }

        if (Cursor.lockState == CursorLockMode.Locked)
        {
            yaw += Input.GetAxis("Mouse X") * 2.2f;
            pitch = Mathf.Clamp(pitch - Input.GetAxis("Mouse Y") * 2.2f, -80f, 80f);
        }
        transform.rotation = Quaternion.Euler(0f, yaw, 0f);
        cam.localRotation = Quaternion.Euler(pitch, 0f, 0f);

        float speed = Input.GetKey(KeyCode.LeftShift) ? 6.4f : 4.5f;
        Vector3 wish = transform.right * Input.GetAxisRaw("Horizontal") + transform.forward * Input.GetAxisRaw("Vertical");
        if (wish.sqrMagnitude > 1f) wish.Normalize();
        body.SimpleMove(wish * speed);

        gun.TickReload();
        if (Input.GetKeyDown(KeyCode.R)) gun.BeginReload();
        if (Input.GetMouseButton(0) && Cursor.lockState == CursorLockMode.Locked)
            gun.TryFire(cam.position, cam.forward, 0.012f);
    }
}
