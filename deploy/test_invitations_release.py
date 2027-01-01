"""Unit tests for invitation release safety; no real services or credentials."""
from pathlib import Path
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
import invitations_release as runner


class InvitationsReleaseTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.live = self.root / 'invitations'
        self.backups = self.root / 'backups'
        self.data = self.root / 'data'
        for p in (self.live, self.backups, self.data):
            p.mkdir()
        for name in ('server', 'public', 'tests', 'deploy'):
            (self.live/name).mkdir()
            (self.live/name/'fixture.txt').write_text('old')
        for name in ('package.json','package-lock.json'):
            (self.live/name).write_text('{}')
        (self.data/'paid-render.mp4').write_bytes(b'private render')
        for k,p in dict(ROOT=self.root, LIVE=self.live, BACKUPS=self.backups, DATA=self.data,
                        CURRENT=self.root/'active.json', PENDING=self.root/'pending.json',
                        FAILED=self.root/'failed.json', PREVIOUS=self.root/'previous.json').items():
            self.mock(k,p)
        self.old_digest = runner.fingerprint(runner.inventory(self.live, live=True))
        runner.write(runner.CURRENT, {'sha':'old','tree':'old-tree','digest':self.old_digest})
        self.store = SimpleNamespace(fetch=lambda:'new-sha',exchange=self.exchange)
        self.mock('store',self.store)
        self.mock('tree',lambda sha:'new-tree')
        self.mock('running',lambda u:True)
        self.mock('health',lambda *a:True)
        self.mock('start',lambda *a:None)
        self.mock('stop',lambda *a,**kw:None)
        self.mock('stage',self.stage)
        self.mock('release_parent',lambda *a,**kw:None)

    def mock(self,key,value):
        context = patch.object(runner,key,value)
        context.start()
        self.addCleanup(context.stop)

    def exchange(self,a,b):
        # Simulate atomic directory exchange in a disposable path.
        tmp=self.root/'exchange'
        a.rename(tmp); b.rename(a); tmp.rename(b)

    def stage(self,sha,candidate):
        for name in ('server','public','tests','deploy'):
            (candidate/name).mkdir()
            (candidate/name/'fixture.txt').write_text('new')
        for name in ('package.json','package-lock.json'):
            (candidate/name).write_text('{}')
        (candidate/'DEPLOYED_COMMIT').write_text(sha)
        return runner.fingerprint(runner.inventory(candidate))

    def assert_old(self):
        self.assertEqual((self.live/'server/fixture.txt').read_text(),'old')
        self.assertEqual((self.data/'paid-render.mp4').read_bytes(),b'private render')
        self.assertEqual(runner.read(runner.CURRENT)['digest'],self.old_digest)
        self.assertFalse(runner.PENDING.exists())

    def test_service_owned_runtime_check_drops_privileges(self):
        node=self.root/'node'
        node.write_text('mock')
        node.chmod(0o755)
        import os
        user=SimpleNamespace(pw_uid=os.getuid(),pw_gid=os.getgid(),pw_dir='/nonsecret-home')
        with patch.object(runner.pwd,'getpwnam',return_value=user), patch.object(runner,'output',return_value='24') as invoke:
            self.assertEqual(runner.node_major(node),24)
            self.assertEqual(invoke.call_args.kwargs['user'],user.pw_uid)
            self.assertEqual(invoke.call_args.kwargs['group'],user.pw_gid)
            self.assertEqual(invoke.call_args.kwargs['extra_groups'],())
            self.assertEqual(invoke.call_args.kwargs['env']['PATH'],'/usr/bin:/bin')
            node.chmod(0o777)
            with self.assertRaisesRegex(RuntimeError,'unsafe Node runtime'):
                runner.node_major(node)
            self.assertEqual(invoke.call_count,1)

    def test_promotes_invitation_only_and_rolls_back(self):
        runner.poll()
        self.assertEqual((self.live/'server/fixture.txt').read_text(),'new')
        self.assertEqual(runner.read(runner.CURRENT)['reported_sha'],'new-sha')
        self.assertEqual((self.data/'paid-render.mp4').read_bytes(),b'private render')
        runner.restore(runner.read(runner.PREVIOUS))
        self.assert_old()

    def test_same_tree_does_not_restart(self):
        self.mock('tree',lambda sha:'old-tree')
        self.mock('stage',lambda *a:self.fail('unchanged source rebuilt'))
        runner.poll()
        self.assert_old()

    def test_drift_blocks_before_build(self):
        (self.live/'public/fixture.txt').write_text('manual change')
        self.mock('stage',lambda *a:self.fail('drift overwritten'))
        with self.assertRaisesRegex(RuntimeError,'Live-only'):
            runner.poll()
        self.assertEqual((self.live/'public/fixture.txt').read_text(),'manual change')

    def test_unmanaged_data_folder_blocks(self):
        (self.live/'data').mkdir()
        with self.assertRaisesRegex(RuntimeError,'Unmanaged entries'):
            runner.poll()

    def test_managed_symlink_rejected(self):
        (self.live/'public/unsafe').symlink_to(self.data)
        with self.assertRaisesRegex(RuntimeError,'Unexpected source'):
            runner.inventory(self.live,live=True)

    def test_build_failure_leaves_old(self):
        def fail(*a): raise RuntimeError('test failed')
        self.mock('stage',fail)
        with self.assertRaisesRegex(RuntimeError,'test failed'):
            runner.poll()
        self.assert_old()

    def test_new_source_arrives_during_build(self):
        versions=iter(['new-tree','newer-tree'])
        self.mock('tree',lambda sha:next(versions))
        runner.poll()
        self.assert_old()

    def test_release_health_failure_rolls_back(self):
        def start(checkout,sha=None):
            self.assertTrue(checkout)
            if sha=='new-sha':
                raise RuntimeError('health failed')
        self.mock('start',start)
        with self.assertRaisesRegex(RuntimeError,'health failed'):
            runner.poll()
        self.assert_old()

    def test_graceful_stop_failure_leaves_old(self):
        def fail(*a,**kw): raise RuntimeError('worker not drained')
        self.mock('stop',fail)
        with self.assertRaisesRegex(RuntimeError,'worker not drained'):
            runner.poll()
        self.assert_old()

    def test_base_mismatch_never_enrolls(self):
        self.mock('checkout_source',lambda *a: {'server/fixture.txt':'different'})
        with self.assertRaisesRegex(RuntimeError,'Reconcile live-only changes'):
            runner.compare_baseline('sha','main')
        self.assert_old()

    def test_explicit_digest_only_allows_old_helpers(self):
        target = runner.inventory(self.live)
        target['tests/fixture.txt'] = 'new-test'
        target['deploy/new.sh'] = 'new-helper'
        self.mock('checkout_source',lambda *a:target)
        self.assertEqual(runner.compare_baseline('sha','main',self.old_digest),self.old_digest)

    def test_even_approved_digest_refuses_runtime_difference(self):
        target = runner.inventory(self.live)
        target['server/fixture.txt'] = 'different'
        self.mock('checkout_source',lambda *a:target)
        with self.assertRaisesRegex(RuntimeError,'Unreviewed runtime divergence'):
            runner.compare_baseline('sha','main',self.old_digest)

    def test_explicit_digest_rejects_extra_live_source(self):
        target = runner.inventory(self.live)
        del target['tests/fixture.txt']
        self.mock('checkout_source',lambda *a:target)
        with self.assertRaisesRegex(RuntimeError,'Reconcile live-only changes'):
            runner.compare_baseline('sha','main',self.old_digest)

    def test_market_script_only_difference(self):
        source = b'<head>\n<script src="/snera-market.js"></script><title>Wedding</title>'
        old = b'<head><title>Wedding</title>'
        import hashlib
        with patch.object(runner.sp,'check_output',return_value=source):
            self.assertTrue(runner.market_only_difference('sha','public/weddings.html',hashlib.sha256(old).hexdigest()))
            self.assertFalse(runner.market_only_difference('sha','public/weddings.html','unrelated'))
            self.assertFalse(runner.market_only_difference('sha','public/other.html',hashlib.sha256(old).hexdigest()))

    def test_two_failed_builds_stop_retry(self):
        runner.write(runner.FAILED, {'sha':'new-sha','attempts':2})
        self.mock('stage',lambda *a:self.fail('exceeded retries'))
        runner.poll()
        self.assert_old()

    def test_pending_exchange_recovery(self):
        candidate=Path(tempfile.mkdtemp(prefix='snera-invites-',dir=self.backups))
        self.stage('new-sha',candidate)
        tx={'candidate':str(candidate),'old_inode':self.live.stat().st_ino,
            'candidate_inode':candidate.stat().st_ino,'checkout':True,'before':runner.read(runner.CURRENT)}
        runner.write(runner.PENDING,tx)
        self.exchange(self.live,candidate)
        runner.restore(tx)
        self.assert_old()

if __name__ == '__main__':
    unittest.main()
