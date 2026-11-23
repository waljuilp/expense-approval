*** Settings ***
Library         Browser
Library         OperatingSystem
Library         Process
Library         Collections
Suite Setup     Start Application Server
Suite Teardown  Stop Application Server
Test Setup      Open Application
Test Teardown   Close Browser

*** Variables ***
${HOST}             127.0.0.1
${PORT}             8732
${BASE_URL}         http://${HOST}:${PORT}/
${BROWSER_ENGINE}   chromium
${BROWSER_CHANNEL}  ${EMPTY}
${STORAGE_KEY}      expense-approval.expenses
${PYTHON_EXECUTABLE}  python3
${ROOT}             ${EMPTY}
${SERVER_PROCESS}   ${NONE}

*** Test Cases ***
All Initial User Interface Components Are Visible
    [Tags]    AC-006    AC-007    AC-008
    Get Text    css=h1    ==    Expense Approval
    Get Text    id=pending-count    ==    0 submitted
    Get Text    id=total-amount    ==    Approved: €0.00
    Get Text    css=section.panel:first-of-type h2    ==    Submit an expense
    Get Text    css=label[for="description"]    ==    Description
    Get Text    css=label[for="amount"]    ==    Amount (€)
    Get Text    css=label[for="category"]    ==    Category
    Get Text    css=label[for="notes"]    ==    Notes (optional)
    Wait For Elements State    id=description    visible
    Wait For Elements State    id=amount    visible
    Wait For Elements State    id=category    visible
    Wait For Elements State    id=notes    visible
    Get Text    css=button[type="submit"]    ==    Submit expense
    Get Element Count    css=#category option    ==    4
    Get Text    css=#category option:nth-of-type(1)    ==    Travel
    Get Text    css=#category option:nth-of-type(2)    ==    Office
    Get Text    css=#category option:nth-of-type(3)    ==    Training
    Get Text    css=#category option:nth-of-type(4)    ==    Other
    Get Text    css=section.panel-wide h2    ==    Expenses
    Filter Buttons Should Be Available
    Get Attribute    css=#filters [data-filter="all"]    aria-pressed    ==    true
    Wait For Elements State    id=empty-message    visible
    Get Text    id=empty-message    ==    No expenses to display.
    Get Element Count    css=#expense-list > li    ==    0
    Get Element States    id=storage-error    contains    hidden

Form Inputs Validate And Submit A Visible Approved Expense
    [Tags]    AC-006    AC-007
    Click    css=button[type="submit"]
    ${description_invalid}=    Evaluate JavaScript
    ...    id=description
    ...    (element) => !element.validity.valid
    Should Be Equal    ${description_invalid}    ${TRUE}
    Fill Text    id=description    Conference taxi
    Fill Text    id=amount    125.50
    Select Options By    id=category    text    Travel
    Fill Text    id=notes    Airport to hotel
    Click    css=button[type="submit"]
    Expense Should Be Visible
    ...    Conference taxi
    ...    Travel
    ...    Airport to hotel
    ...    €125.50
    ...    APPROVED
    Get Text    id=pending-count    ==    0 submitted
    Get Text    id=total-amount    ==    Approved: €125.50
    Get Element Count    css=#expense-list button[data-action]    ==    1
    Get Text    css=#expense-list button[data-action="delete"]    ==    Delete
    Reload Page
    Expense Should Be Visible
    ...    Conference taxi
    ...    Travel
    ...    Airport to hotel
    ...    €125.50
    ...    APPROVED

Manager Approval Expense Components And Actions Work
    [Tags]    AC-006    AC-007    AC-009
    Submit Expense    Equipment purchase    1250.25    Office    Requires approval
    Expense Should Be Visible
    ...    Equipment purchase
    ...    Office
    ...    Requires approval
    ...    €1,250.25
    ...    PENDING MANAGER APPROVAL
    Get Text    id=pending-count    ==    1 submitted
    Get Text    id=total-amount    ==    Approved: €0.00
    Get Text    css=button[data-action="approve"]    ==    Manager approve
    Get Text    css=button[data-action="reject"]    ==    Reject
    Get Text    css=button[data-action="delete"]    ==    Delete
    Click    css=button[data-action="approve"]
    Get Text    css=.status    ==    APPROVED
    Get Text    id=pending-count    ==    0 submitted
    Get Text    id=total-amount    ==    Approved: €1,250.25
    Get Element Count    css=button[data-action="approve"]    ==    0
    Reload Page
    Get Text    css=.status    ==    APPROVED

Filters And All Conditionally Visible Expense Actions Work
    [Tags]    AC-006    AC-008    AC-009
    Seed Expenses
    ...    [{"id":"legacy","description":"Legacy submission","amount":25,"category":"Other","notes":"","status":"SUBMITTED"},{"id":"manager","description":"Manager pending","amount":1001,"category":"Training","notes":"Review me","status":"PENDING_MANAGER_APPROVAL"},{"id":"approved","description":"Approved item","amount":50,"category":"Office","notes":"","status":"APPROVED"},{"id":"rejected","description":"Rejected item","amount":75,"category":"Travel","notes":"","status":"REJECTED"}]
    Get Element Count    css=#expense-list > li    ==    4
    Click    css=#filters [data-filter="SUBMITTED"]
    Get Attribute    css=#filters [data-filter="SUBMITTED"]    aria-pressed    ==    true
    Get Element Count    css=#expense-list > li    ==    2
    Get Text    css=#expense-list > li:first-child .status    ==    SUBMITTED
    Get Text    css=#expense-list > li:nth-child(2) .status    ==    PENDING MANAGER APPROVAL
    Get Text    css=#expense-list > li:first-child button[data-action="approve"]    ==    Approve
    Click    css=#expense-list > li:first-child button[data-action="approve"]
    Get Element Count    css=#expense-list > li    ==    1
    Get Text    id=total-amount    ==    Approved: €75.00
    Click    css=#expense-list > li:first-child button[data-action="reject"]
    Wait For Elements State    id=empty-message    visible
    Get Text    id=pending-count    ==    0 submitted
    Click    css=#filters [data-filter="APPROVED"]
    Get Attribute    css=#filters [data-filter="APPROVED"]    aria-pressed    ==    true
    Get Element Count    css=#expense-list > li    ==    2
    Click    css=#filters [data-filter="REJECTED"]
    Get Attribute    css=#filters [data-filter="REJECTED"]    aria-pressed    ==    true
    Get Element Count    css=#expense-list > li    ==    2
    Click    css=#expense-list > li:first-child button[data-action="delete"]
    Get Element Count    css=#expense-list > li    ==    1
    Click    css=#filters [data-filter="all"]
    Get Attribute    css=#filters [data-filter="all"]    aria-pressed    ==    true
    Get Element Count    css=#expense-list > li    ==    3

Storage Error Components Are Visible On Load And Save Failures
    [Tags]    AC-006    AC-007
    Evaluate JavaScript
    ...    ${None}
    ...    () => localStorage.setItem('expense-approval.expenses', '{"invalid": true}')
    Go To    ${BASE_URL}
    Wait For Elements State    id=storage-error    visible
    Get Text    id=storage-error    ==    Could not load saved expenses. Changes are disabled to protect your data.
    Get Attribute    css=button[type="submit"]    disabled    ==    ${EMPTY}
    Evaluate JavaScript
    ...    ${None}
    ...    () => localStorage.setItem('expense-approval.expenses', '[]')
    Go To    ${BASE_URL}
    Wait For Elements State    id=storage-error    hidden
    Evaluate JavaScript
    ...    ${None}
    ...    () => { Storage.prototype.setItem = () => { throw new Error('simulated write failure'); }; }
    Submit Expense    Unsaved expense    10.00    Other    Save failure
    Wait For Elements State    id=storage-error    visible
    Get Text    id=storage-error    ==    Could not save your changes. Please check browser storage.
    Get Element Count    css=#expense-list > li    ==    0

*** Keywords ***
Start Application Server
    ${root}=    Normalize Path    ${CURDIR}${/}..${/}..
    Set Suite Variable    ${ROOT}    ${root}
    ${process}=    Start Process
    ...    ${PYTHON_EXECUTABLE}
    ...    -m
    ...    http.server
    ...    ${PORT}
    ...    --bind
    ...    ${HOST}
    ...    cwd=${ROOT}
    ...    alias=expense-approval-server
    ...    stdout=${OUTPUT DIR}${/}server.log
    ...    stderr=STDOUT
    Set Suite Variable    ${SERVER_PROCESS}    ${process}
    Wait Until Keyword Succeeds    5x    200ms    Verify Application Server

Verify Application Server
    ${probe}=    Set Variable
    ...    import urllib.request; urllib.request.urlopen('${BASE_URL}', timeout=1).read(1)
    ${result}=    Run Process    ${PYTHON_EXECUTABLE}    -c    ${probe}
    Should Be Equal As Integers    ${result.rc}    0

Stop Application Server
    IF    $SERVER_PROCESS is not None
        Terminate Process    expense-approval-server
        Wait For Process    expense-approval-server
    END

Open Application
    Set Browser Timeout    10s
    IF    '${BROWSER_CHANNEL}' != '${EMPTY}'
        New Browser    ${BROWSER_ENGINE}    headless=True    channel=${BROWSER_CHANNEL}
    ELSE
        New Browser    ${BROWSER_ENGINE}    headless=True
    END
    New Context
    New Page    ${BASE_URL}

Filter Buttons Should Be Available
    Get Text    css=#filters [data-filter="all"]    ==    All
    Get Text    css=#filters [data-filter="SUBMITTED"]    ==    Submitted
    Get Text    css=#filters [data-filter="APPROVED"]    ==    Approved
    Get Text    css=#filters [data-filter="REJECTED"]    ==    Rejected
    Get Element Count    css=#filters button    ==    4

Submit Expense
    [Arguments]    ${description}    ${amount}    ${category}    ${notes}
    Fill Text    id=description    ${description}
    Fill Text    id=amount    ${amount}
    Select Options By    id=category    text    ${category}
    Fill Text    id=notes    ${notes}
    Click    css=button[type="submit"]

Expense Should Be Visible
    [Arguments]    ${description}    ${category}    ${notes}    ${amount}    ${status}
    Get Text    css=.expense-title    ==    ${description}
    Get Text    css=.expense-meta    ==    ${category}
    Get Text    css=.expense-notes    ==    ${notes}
    Get Text    css=.expense-amount    ==    ${amount}
    Get Text    css=.status    ==    ${status}

Seed Expenses
    [Arguments]    ${expenses}
    Evaluate JavaScript
    ...    ${None}
    ...    (value) => localStorage.setItem('expense-approval.expenses', value)
    ...    arg=${expenses}
    Go To    ${BASE_URL}

Reload Page
    Go To    ${BASE_URL}
