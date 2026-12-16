"""Local tests. Run python3 -m unittest discover -s deploy on Linux."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import snera as runner


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root = Path(temp.name)
        self.old = root / 'backend/vps-2'
        settings = dict(ROOT=root, LIVE=root/'frontend', CONF=root/'release.conf',
                        CURRENT=root/'active.json', PREVIOUS=root/'previous.json',
                        PENDING=root/'pending.json', FAILED=root/'failed.json',
                        IMAGES=root/'images')
        for key, value in settings.items():
            self.mock(key, value)
        for p in [self.old, runner.IMAGES, runner.LIVE, root/'backups']:
            p.mkdir(parents=True)
        (self.old/'uploads').symlink_to(runner.IMAGES)
        (self.old/'vps.cjs').write_text('// fixture')
        (runner.IMAGES/'existing.webp').write_bytes(b'keep')
        (runner.LIVE/'index.html').write_text('old')
        runner.CONF.write_text('[Service]\nWorkingDirectory='+str(self.old)+'\n')
        self.mock('output', lambda *cmd: runner.CONF.read_text().split('=')[1].strip())
        self.mock('restart', lambda: None)
        self.mock('api_ok', lambda auth: None)
        self.mock('check_web', lambda: None)
        self.mock('stage', self.stage)
        self.mock('fetch', lambda: 'abc123')
        self.mock('cleanup', lambda: None)

    def mock(self, name, value):
        context = patch.object(runner, name, value)
        context.start()
        self.addCleanup(context.stop)

    def stage(self, work, old, sha):
        be, web = work/'backend', work/'frontend'
        be.mkdir()
        web.mkdir()
        (be/'uploads').symlink_to(runner.IMAGES)
        (be/'vps.cjs').write_text('// fixture')
        (web/'index.html').write_text(sha)
        return be, web

    def assert_original(self):
        self.assertEqual(runner.active(), self.old)
        self.assertEqual((runner.LIVE/'index.html').read_text(), 'old')
        self.assertEqual((runner.IMAGES/'existing.webp').read_bytes(), b'keep')
        self.assertFalse(runner.PENDING.exists())

    def test_deploy_noop_and_rollback(self):
        runner.deploy()
        self.assertNotEqual(runner.active(), self.old)
        self.assertEqual((runner.LIVE/'index.html').read_text(), 'abc123')
        self.mock('stage', lambda *args: self.fail('rebuilt an unchanged release'))
        runner.deploy()
        runner.restore(runner.read(runner.PREVIOUS))
        self.assert_original()

    def test_bad_web_rolls_back(self):
        def fail():
            raise RuntimeError('bad storefront')
        self.mock('check_web', fail)
        with self.assertRaisesRegex(RuntimeError, 'bad storefront'):
            runner.deploy()
        self.assert_original()

    def test_bad_api_rolls_back(self):
        def fail(auth):
            if auth:
                raise RuntimeError('bad API')
        self.mock('api_ok', fail)
        with self.assertRaisesRegex(RuntimeError, 'bad API'):
            runner.deploy()
        self.assert_original()

    def test_superseded_build_is_not_promoted(self):
        revisions = iter(['abc123', 'def456'])
        self.mock('fetch', lambda: next(revisions))
        runner.deploy()
        self.assert_original()

    def test_failed_build_leaves_site_and_uploads_intact(self):
        def fail(*args):
            raise RuntimeError('npm failed')
        self.mock('stage', fail)
        with self.assertRaisesRegex(RuntimeError, 'npm failed'):
            runner.deploy()
        self.assert_original()
