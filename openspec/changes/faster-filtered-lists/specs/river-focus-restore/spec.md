## ADDED Requirements

### Requirement: Enter respects the focused control
In the article list view, Enter SHALL activate a focused button or link. When no control has focus, Enter SHALL open the selected article. Moving the selection by keyboard SHALL release focus from a control.

#### Scenario: Focused button
- **WHEN** a button in the list view has keyboard focus and the reader presses Enter
- **THEN** the button SHALL be activated and no article SHALL open

#### Scenario: Selection moved after using a button
- **WHEN** the reader activates a button, then presses `j` and Enter
- **THEN** the selected article SHALL open
