import unittest
from unittest.mock import Mock
from PySide6.QtCore import Qt
from app.timing import ForegroundClock


class ClockTest(unittest.TestCase):
    def test_pairs_requests_only_in_foreground(self):
        app,api=Mock(),Mock()
        app.applicationState.return_value=Qt.ApplicationState.ApplicationInactive
        api.timeBeginPeriod.return_value=0
        clock=ForegroundClock(app,api)
        api.timeBeginPeriod.assert_not_called()
        for _ in range(2):clock.change(Qt.ApplicationState.ApplicationActive)
        api.timeBeginPeriod.assert_called_once_with(1)
        clock.change(Qt.ApplicationState.ApplicationHidden)
        clock.stop()
        api.timeEndPeriod.assert_called_once_with(1)
        clock.change(Qt.ApplicationState.ApplicationActive)
        app.aboutToQuit.connect.call_args.args[0]()
        self.assertEqual(api.timeEndPeriod.call_count,2)
        self.assertFalse(clock.running)

    def test_no_release_after_failed_request(self):
        app,api=Mock(),Mock()
        app.applicationState.return_value=Qt.ApplicationState.ApplicationActive
        api.timeBeginPeriod.return_value=97
        clock=ForegroundClock(app,api)
        clock.stop()
        api.timeEndPeriod.assert_not_called()
