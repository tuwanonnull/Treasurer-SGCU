"""Verify captured production artifacts against the private deployment overlay."""
import collections
import hashlib
import json
import pathlib
import sys
import zipfile

before_dir, after_dir, overlay_dir = map(pathlib.Path, sys.argv[1:])
before = json.loads((before_dir / 'deployment-state.json').read_text())
after = json.loads((after_dir / 'deployment-state.json').read_text())
overlay = json.loads((overlay_dir / 'deployment-overlay.json').read_text())
manifest = json.loads((after_dir / 'rollback-manifest.json').read_text())
sha = lambda b: hashlib.sha256(b).hexdigest()
for file, checksum in manifest['files'].items():
    assert sha((after_dir / file).read_bytes()) == checksum, 'Capture changed'
for file, checksum in overlay['files'].items():
    assert sha((overlay_dir / file).read_bytes()) == checksum, 'Overlay changed'
assert sha((overlay_dir / 'functions/.env.departmentwebsite-5aec1').read_bytes()) == overlay['environmentSha256']
old_functions = {f['name']: f for f in before['functions']}
assert {f['name'] for f in after['functions']} == set(old_functions)
params = dict(line.split('=', 1) for line in (overlay_dir / 'functions/.env.departmentwebsite-5aec1').read_text().splitlines())
for f in after['functions']:
    assert f['state'] == 'ACTIVE' and f['buildConfig']['runtime'] == 'nodejs22'
    assert f['updateTime'] != old_functions[f['name']]['updateTime']
    service = f['serviceConfig']
    old_service = old_functions[f['name']]['serviceConfig']
    for key in ['serviceAccountEmail', 'ingressSettings']:
        assert service.get(key) == old_service.get(key), 'Service access changed'
    assert service.get('secretEnvironmentVariables', []) == old_service.get('secretEnvironmentVariables', []), 'Secret bindings changed'
    for k, v in params.items():
        assert service['environmentVariables'][k] == v, 'Parameter changed'
    source = f['buildConfig'].get('sourceProvenance', {}).get('resolvedStorageSource') or f['buildConfig']['source']['storageSource']
    archives = [a for a in manifest['archives'] if a['bucket'] == source['bucket'] and a['object'] == source['object']]
    assert len(archives) == 1
    with zipfile.ZipFile(after_dir / archives[0]['file']) as z:
        expected = {k.removeprefix('functions/'): v for k, v in overlay['files'].items() if k.startswith('functions/')}
        expected['.env.departmentwebsite-5aec1'] = overlay['environmentSha256']
        actual = {n for n in z.namelist() if not n.endswith('/')}
        assert actual == set(expected), 'Uploaded source scope changed'
        for file, checksum in expected.items():
            assert sha(z.read(file)) == checksum, 'Uploaded source changed'

def index_signature(i):
    group = i.get('collectionGroup') or i['name'].split('/collectionGroups/')[1].split('/')[0]
    return json.dumps([group, i['queryScope'], i['fields']], sort_keys=True)

wanted_indexes = json.loads((overlay_dir / 'firestore.indexes.json').read_text())['indexes']
assert {index_signature(i) for i in after['indexes']} == {index_signature(i) for i in wanted_indexes}
index_receipt = json.loads((overlay_dir / 'index-readiness.json').read_text())
assert index_receipt['project'] == after['project'] and index_receipt['checkedAt'] >= after['capturedAt']
assert {index_signature(i) for i in index_receipt['indexes']} == {index_signature(i) for i in wanted_indexes}
assert all(i['state'] == 'READY' for i in index_receipt['indexes']), 'Indexes not ready'
rules_files = after['ruleset']['source']['files']
assert len(rules_files) == 1
assert sha(rules_files[0]['content'].encode()) == overlay['files']['firestore.rules'], 'Rules mismatch'

def jobs(state):
    keys = ['name', 'schedule', 'timeZone', 'state', 'retryConfig', 'attemptDeadline', 'httpTarget', 'pubsubTarget']
    return sorted([{k: j[k] for k in keys if k in j} for j in state['schedulers']], key=lambda j: j['name'])

assert jobs(before) == jobs(after), 'Scheduler configuration changed'
result = {'verified': True, 'releaseDigest': overlay['releaseDigest'], 'functionsActive': len(after['functions']),
          'sourceArchivesVerified': len(after['functions']), 'indexesReady': len(after['indexes']),
          'rulesSha256': overlay['files']['firestore.rules'], 'schedulersUnchanged': len(after['schedulers']),
          'runtimes': dict(collections.Counter(f['buildConfig']['runtime'] for f in after['functions']))}
(overlay_dir / 'production-verification.json').write_text(json.dumps(result, indent=2) + '\n')
print(json.dumps(result))
