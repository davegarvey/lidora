# river-focus-restore Specification

## Purpose
Keep the reader's place in the article list when they return from reading, restoring focus to the article they viewed or its nearest remaining neighbour.

## Requirements

### Requirement: River restores focus to previously viewed item
When returning to the river, the app SHALL restore focus to the previously opened article if it remains eligible, including in All mode. If Unread mode excludes that article because it is read, focus SHALL move to the next remaining article in the previously displayed order, or the previous remaining article when no next article exists.

#### Scenario: Empty lists and missing articles
- **WHEN** the river cannot restore focus to a previously opened article
- **THEN** an empty list SHALL have no focused article
- **AND** other missing-item cases SHALL preserve existing behaviour without focusing an unrelated filtered-out item

#### Scenario: Return in All mode
- **WHEN** the reader returns from an article still eligible in All mode
- **THEN** focus SHALL return to that article at its current index

#### Scenario: Return in Unread mode
- **WHEN** the reader returns from an article excluded because it is now read
- **THEN** focus SHALL move to the next remaining article, falling back to the previous remaining article
- **AND** that article SHALL be brought into view

#### Scenario: Read the last unread article
- **WHEN** no eligible article remains after returning
- **THEN** the app SHALL clear article focus and show the appropriate empty state

#### Scenario: User opens article via click and returns
- **WHEN** the reader clicks an article and returns to the river
- **THEN** focus SHALL return to that article if eligible, otherwise follow the remaining-neighbour rule

#### Scenario: User opens article via keyboard and returns
- **WHEN** the reader opens a focused article with Enter and returns
- **THEN** focus SHALL return to that article if eligible, otherwise follow the remaining-neighbour rule

#### Scenario: Item no longer exists on return
- **WHEN** the article no longer exists because it was evicted or its feed removed
- **THEN** existing missing-item behaviour SHALL be preserved, with no focused article when the list is empty

#### Scenario: Item appears at different index on return
- **WHEN** the previously opened article remains eligible but its index has changed
- **THEN** focus SHALL use its new index in the eligible list

### Requirement: Enter respects the focused control
In the article list view, Enter SHALL activate a focused button or link. When no control has focus, Enter SHALL open the selected article. Moving the selection by keyboard SHALL release focus from a control.

#### Scenario: Focused button
- **WHEN** a button in the list view has keyboard focus and the reader presses Enter
- **THEN** the button SHALL be activated and no article SHALL open

#### Scenario: Selection moved after using a button
- **WHEN** the reader activates a button, then presses `j` and Enter
- **THEN** the selected article SHALL open
