# PX13 VRAM for GNOME

PX13 VRAM puts the active reserved GPU memory in the GNOME 51 top bar. Open its menu to choose one of the presets your AMDGPU firmware exposes. The check mark shows the selected preset. A new selection applies after restart.

This extension targets the ASUS ProArt PX13 HN7306EA with AMD Strix Halo. It reads the active size and preset list from AMDGPU. It sends changes through `fwupd` so GNOME can ask for administrator authorization. [AMDGPU UMA documentation](https://docs.kernel.org/gpu/amdgpu/driver-misc.html#uma-carveout)

## Install

1. On CachyOS, install `fwupd` if needed.

   ```fish
   sudo pacman -S --needed fwupd
   ```

2. Download the extension ZIP and run this command from the folder where you saved it. [Download px13-vram-gnome-51.zip](./px13-vram-gnome-51.zip?raw=1)

   ```fish
   gnome-extensions install ./px13-vram-gnome-51.zip
   ```

3. Sign out and back in so GNOME discovers the extension. Enable it from your desktop terminal and check for `State: ACTIVE`.

   ```fish
   gnome-extensions enable px13-vram@local
   gnome-extensions info px13-vram@local
   ```

## Use

Click **VRAM** in the top bar and choose a size. Approve the administrator prompt, save your work, and restart to apply the reservation. The active size appears in the top bar after you sign in again.

If the presets appear but saving one fails, check whether the firmware service lists **Dedicated Video Memory** on your system.

```fish
fwupdmgr --no-authenticate get-bios-settings com.amd-gpu.uma_carveout
```

To hide the widget, run `gnome-extensions disable px13-vram@local`. The manual covers the terminal method for changing reserved VRAM and the rest of the PX13 CachyOS setup. [PX13 CachyOS manual](https://github.com/vladimirmoushkov/px13-cachyos-manual)
