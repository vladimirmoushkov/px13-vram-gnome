import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {formatSize, readState} from './uma.js';

const firmwareService = 'org.freedesktop.fwupd';
const settingId = 'com.amd-gpu.uma_carveout';

const VramIndicator = GObject.registerClass(class VramIndicator extends PanelMenu.Button {
    _init() {
        super._init(0.0, 'Reserved VRAM');

        this._pendingWrite = false;
        this._disposed = false;
        this._label = new St.Label({text: 'VRAM', y_align: Clutter.ActorAlign.CENTER});
        this.add_child(this._label);
        this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen)
                this._refresh();
        });
        this.connect('destroy', () => {
            this._disposed = true;
        });
        this._refresh();
    }

    _message(text) {
        this.menu.addMenuItem(new PopupMenu.PopupMenuItem(text, {reactive: false}));
    }

    _refresh() {
        this.menu.removeAll();

        let state;
        try {
            state = readState();
        } catch (error) {
            console.warn(`PX13 VRAM: ${error.message}`);
        }

        if (!state) {
            this._label.text = 'VRAM';
            this._message('AMDGPU memory control unavailable');
            return;
        }

        this._label.text = `VRAM ${formatSize(state.activeBytes)}`;
        if (!state.options.length) {
            this._message('No firmware presets available');
            return;
        }

        for (const option of state.options) {
            const selected = option.index === state.selected?.index;
            const label = formatSize(option.bytes);
            const item = new PopupMenu.PopupMenuItem(label);
            item.setOrnament(selected ? PopupMenu.Ornament.CHECK : PopupMenu.Ornament.NONE);
            item.setSensitive(!this._pendingWrite && !selected);
            item.connect('activate', () => this._apply(state.device, option));
            this.menu.addMenuItem(item);
        }

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        if (this._pendingWrite)
            this._message('Waiting for administrator authorization…');
        else if (state.selected && state.selected.bytes !== state.activeBytes)
            this._message(`Restart to apply ${formatSize(state.selected.bytes)}`);
        else
            this._message('Changes apply after restart');
    }

    _apply(device, option) {
        if (this._pendingWrite)
            return;

        try {
            const state = readState();
            if (state?.device !== device ||
                !state.options.some(entry => entry.index === option.index &&
                    entry.firmwareLabel === option.firmwareLabel))
                throw new Error('The available presets changed. Open the menu again.');

            if (state.selected?.index === option.index)
                return;

            const parameters = new GLib.Variant('(a{ss})', [{[settingId]: option.firmwareLabel}]);
            this._pendingWrite = true;
            Gio.DBus.system.call(firmwareService, '/', firmwareService, 'SetBiosSettings', parameters,
                null, Gio.DBusCallFlags.ALLOW_INTERACTIVE_AUTHORIZATION, 120000, null,
                (connection, result) => this._finishApply(connection, result, device, option));
        } catch (error) {
            this._pendingWrite = false;
            Main.notifyError('Could not change reserved VRAM', error.message);
        }
    }

    _finishApply(connection, result, device, option) {
        try {
            connection.call_finish(result);
            if (this._disposed)
                return;

            const saved = readState();
            if (saved?.device !== device || saved.selected?.index !== option.index)
                throw new Error('The driver did not confirm the selected preset.');

            Main.notify('VRAM preset saved', `Restart to apply ${formatSize(option.bytes)}.`);
        } catch (error) {
            if (!this._disposed) {
                if (error instanceof GLib.Error)
                    Gio.DBusError.strip_remote_error(error);
                Main.notifyError('Could not change reserved VRAM', error.message);
            }
        } finally {
            this._pendingWrite = false;
            if (!this._disposed)
                this._refresh();
        }
    }
});

export default class Px13VramExtension extends Extension {
    enable() {
        this._indicator = new VramIndicator();
        Main.panel.addToStatusArea(this.uuid, this._indicator);
    }

    disable() {
        this._indicator?.destroy();
        this._indicator = null;
    }
}
