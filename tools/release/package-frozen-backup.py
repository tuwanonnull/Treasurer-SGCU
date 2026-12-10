"""Package and read back the frozen snapshot and its successful restore proof."""
import hashlib
import json
import pathlib
import sys
import tarfile

folder = pathlib.Path(sys.argv[1]).resolve()
assert folder.is_relative_to(pathlib.Path('.local/database-transfer').resolve())
files = ['source.json', 'inventory.json', 'restore-result.json', 'frozen-source.json']
source = json.loads((folder / 'source.json').read_text())
restore = json.loads((folder / 'restore-result.json').read_text())
frozen = json.loads((folder / 'frozen-source.json').read_text())
assert frozen['payload']['backup']['checksum'] == source['checksum']
assert restore['backupChecksum'] == source['checksum'] and restore['sourceUnchanged'] and restore['typedContentVerified']
assert restore['restored'] == restore['grouped'] == len(source['payload']['documents'])
sha = lambda b: hashlib.sha256(b).hexdigest()
manifest = {'sourceChecksum': source['checksum'], 'frozenSnapshotChecksum': frozen['checksum'],
            'files': {f: sha((folder / f).read_bytes()) for f in files}}
manifest_file = folder / 'archive-manifest.json'
with manifest_file.open('x') as out:
    json.dump(manifest, out, indent=2)
manifest_file.chmod(0o600)
files.append('archive-manifest.json')
archive = folder / 'backup-bundle.tar.gz'
with tarfile.open(archive, 'x:gz') as tar:
    for file in files:
        assert ((folder / file).stat().st_mode & 0o077) == 0
        tar.add(folder / file, arcname=file, recursive=False)
archive.chmod(0o600)
with tarfile.open(archive, 'r:gz') as tar:
    assert sorted(tar.getnames()) == sorted(files)
    for member in tar.getmembers():
        assert member.isfile() and tar.extractfile(member).read() == (folder / member.name).read_bytes()
proof = {'archiveSha256': sha(archive.read_bytes()), 'sourceChecksum': source['checksum'],
         'frozenSnapshotChecksum': frozen['checksum'], 'archiveVerified': True,
         'bytes': archive.stat().st_size, 'members': len(files)}
proof_file = folder / 'bundle-proof.json'
with proof_file.open('x') as out:
    json.dump(proof, out, indent=2)
proof_file.chmod(0o600)
print(json.dumps(proof))
