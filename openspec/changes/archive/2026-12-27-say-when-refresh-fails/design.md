# Design

- The outcome comes from the stored refresh errors of the requested feeds after the refresh, so feeds skipped because their retry time has not passed still count as not refreshed.
- The threshold is half of the requested feeds. Large libraries nearly always hold a few broken feeds, and a notice on every refresh would be noise. A single selected feed always meets the threshold.
- Retrying at once applies only to status 0, where no server was contacted. Retry times set after a server response still hold.
- The notice has no buttons, because a control that disappears after a few seconds is hard to reach. It sits above the phone's bottom bar and any "Show new" button.
