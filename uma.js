import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

const MiB = 1024 ** 2;
const GiB = 1024 ** 3;
const decode = new TextDecoder();

export function formatSize(bytes) {
    if (bytes >= GiB)
        return `${Number((bytes / GiB).toFixed(1))} GiB`;

    return `${Math.round(bytes / MiB)} MiB`;
}

function read(path) {
    const [, contents] = GLib.file_get_contents(path);
    return decode.decode(contents).trim();
}

function readInteger(path) {
    const text = read(path);
    const value = Number(text);
    if (!/^\d+$/.test(text) || !Number.isSafeInteger(value))
        throw new Error(`Unexpected value in ${path}`);

    return value;
}

function findDevice() {
    const cards = Gio.File.new_for_path('/sys/class/drm');
    const entries = cards.enumerate_children('standard::name', Gio.FileQueryInfoFlags.NONE, null);
    try {
        for (let entry; (entry = entries.next_file(null));) {
            const name = entry.get_name();
            if (!/^card\d+$/.test(name))
                continue;

            const device = `/sys/class/drm/${name}/device`;
            if (!GLib.file_test(`${device}/uma/carveout_options`, GLib.FileTest.EXISTS))
                continue;

            const address = GLib.path_get_basename(GLib.file_read_link(device));
            if (/^[\da-f]{4}:[\da-f]{2}:[\da-f]{2}\.[0-7]$/.test(address))
                return `/sys/bus/pci/devices/${address}`;
        }
        return null;
    } finally {
        entries.close(null);
    }
}

export function parseOptions(contents) {
    return contents.split('\n').flatMap(line => {
        const match = line.match(/^(\d+):\s*.*?\((\d+)\s+(MB|GB)\)\s*$/);
        if (!match)
            return [];

        const [, index, size, unit] = match;
        return [{
            index: Number(index),
            bytes: Number(size) * (unit === 'GB' ? GiB : MiB),
            firmwareLabel: line.slice(line.indexOf(':') + 1).trim(),
        }];
    });
}

export function readState() {
    const device = findDevice();
    if (!device)
        return null;

    const options = parseOptions(read(`${device}/uma/carveout_options`));
    const index = readInteger(`${device}/uma/carveout`);
    return {
        device,
        options,
        selected: options.find(option => option.index === index),
        activeBytes: readInteger(`${device}/mem_info_vram_total`),
    };
}
