// ==UserScript==
// @name         HLTB+
// @namespace    http://tampermonkey.net/
// @version      0.9.11b
// @description  QoL improvements for HLTB
// @author       RunePML
// @match        https://howlongtobeat.com/*
// @icon         https://www.google.com/s2/favicons?sz=64&domain=howlongtobeat.com
// @grant        none
// @downloadURL https://update.greasyfork.org/scripts/583271/HLTB%2B.user.js
// @updateURL https://update.greasyfork.org/scripts/583271/HLTB%2B.meta.js
// ==/UserScript==

(function () {
    'use strict';

    const ID_PREFIX = 'HLTBP_';
    const editPage = {
        progressTimer: {
            timerRunning: false,
            timerPaused: false
        },
        currentProgress: 0,
        lists: {
            playing: false,
            backlog: false,
            replays: false,
            completed: false,
            retired: false,
            custom1: { in: false, name: '' },
            custom2: { in: false, name: '' },
            custom3: { in: false, name: '' },
        },
        score: 0
    };

    const statsPage = {
        categorySelect: null,
        yearSelect: null,
        platformSelect: null,
        storefrontSelect: null,
    }

    let options = {
        journalEnabled: false,
        retroAchievements: {
            username: '',
            apiKey: ''
        }
    };

    let raAPI = null;

    let notificationsContainer = null;
    let currentPage = [];
    let journalDialogContainer = null;
    let journalContainer = null;
    let spinnerContainer = null;
    let modalDialogContainer = null;

    setTimeout(() => {
        console.log('HLTB+ is running');
        loadResources();
        loadOptions();
        initNavigationObserver();
        onNavigate();
    }, 500);

    function findCurrentPage() {
        currentPage = window.location.pathname.substring(1).split('/');
    }

    function waitForElement(selector, callback, maxAttempts = -1) {
        let attempts = 0;
        let waitInterval = setInterval(() => {
            let element = document.querySelector(selector);
            if (element) {
                clearInterval(waitInterval);
                callback(element);
                return;
            } else if (maxAttempts !== -1) {
                attempts++;
                if (attempts > maxAttempts) {
                    clearInterval(waitInterval);
                    console.error('waitForElement(): Element with selector', selector, 'not found');
                }
            }
        }, 100);
    }

    function loadResources() {
        const fa = document.createElement('script');
        fa.src = 'https://kit.fontawesome.com/dadefcdbd4.js';
        fa.crossOrigin = 'anonymous';
        document.body.appendChild(fa);
    }

    function loadOptions() {
        const loadedOptions = localStorage.getItem(ID_PREFIX + 'options');
        if (!loadedOptions)
            return;

        options = JSON.parse(loadedOptions);
        console.log('Loaded options:', options);
    }

    function saveOptions() {
        localStorage.setItem(ID_PREFIX + 'options', JSON.stringify(options));
    }

    function initNavigationObserver() {
        setInterval(() => {
            const prevPage = JSON.stringify(currentPage);
            findCurrentPage();

            if (prevPage !== JSON.stringify(currentPage)) {
                console.log('Navigated from', prevPage, 'to', JSON.stringify(currentPage));
                onNavigate();
            }
        }, 300);

        // Guard to avoid losing progress on a running timer when reloading or closing the tab
        window.addEventListener('beforeunload', (event) => {
            if (editPage.progressTimer.timerRunning) {
                event.preventDefault();
                event.returnValue = '';
            }
        });
    }

    function onNavigate() {
        setMainBackgroundColor('transparent');
        addUserLoginEvents();

        switch (currentPage[0]) {
            case 'submit':
                if (currentPage[1] && currentPage[1] === 'edit') {
                    openSpinner();
                    onEditPage();
                }
                break;
            case 'user':
                onUserPage();

                if (currentPage[2] && currentPage[2] === 'games') {
                    onGamesPage();
                } else if (currentPage[2] && currentPage[2] === 'options') {
                    onOptionsPage();
                } else if (currentPage[2] && currentPage[2] === 'stats') {
                    onStatsPage();
                }
                break;
            default:
                // Do nothing
                break;
        }
    }

    function onEditPage() {
        waitForElement('#tool_community', communityStats => {
            addGameUserStats(communityStats.parentElement);
        }, 20);

        waitForElement('.in.back_secondary.shadow_box.mobile_hide', progressTimer => {
            customizeProgressTimer(progressTimer);
        }, 20);

        waitForElement('#progress_jump', currentProgressElement => {
            waitForElement('#list_p', () => {
                addGameEditEvents(currentProgressElement);
                closeSpinner();
            });
        });
    }

    function onUserPage() {
        waitForElement('[class*="_profile_nav"]', navigationElement => {
            if (options.journalEnabled)
                addJournalTab(navigationElement);
        });
    }

    function onGamesPage() {
        waitForElement('.form_button.back_red', resetFiltersBtn => {
            if (document.querySelector('#' + ID_PREFIX + 'export_btn'))
                return;

            const buttonsContainer = resetFiltersBtn.parentElement;

            const exportBtn = document.createElement('button');
            exportBtn.id = ID_PREFIX + 'export_btn';
            exportBtn.type = 'button';
            resetFiltersBtn.classList.forEach(cssClass => exportBtn.classList.add(cssClass));
            exportBtn.classList.add('back_green');
            exportBtn.innerText = 'Export list';
            exportBtn.addEventListener('click', exportGamesList);
            buttonsContainer.appendChild(exportBtn);

            const fieldsBtn = document.createElement('button');
            fieldsBtn.id = ID_PREFIX + 'fields_btn';
            fieldsBtn.type = 'button';
            resetFiltersBtn.classList.forEach(cssClass => fieldsBtn.classList.add(cssClass));
            fieldsBtn.classList.add('back_green');
            fieldsBtn.innerText = 'v';
            fieldsBtn.addEventListener('click', toggleExportFields);
            buttonsContainer.appendChild(fieldsBtn);

            const fields = document.createElement('div');
            fields.id = ID_PREFIX + 'fields';
            fields.style = 'position: absolute; z-index: 1; right: 24px; padding: 20px; display: flex; flex-direction: column; align-items: end; display: none;';
            fields.classList.add('back_green', 'shadow_box');
            buttonsContainer.appendChild(fields);

            ['Game', 'Platform', 'Progress', 'Rating'].forEach(label => {
                const fieldCb = document.createElement('input');
                fieldCb.id = ID_PREFIX + 'field_' + label.toLocaleLowerCase();
                fieldCb.name = fieldCb.id;
                fieldCb.type = 'checkbox';
                fieldCb.checked = true;

                const fieldLabel = document.createElement('label');
                fieldLabel.for = fieldCb.id;
                fieldLabel.innerText = label;
                fieldLabel.appendChild(fieldCb);
                fields.appendChild(fieldLabel);
            });
        }, 20);
    }

    function onOptionsPage() {
        waitForElement('.contain_out:nth-child(2) .contain_in', optionsContainer => {
            const optionsColumns = optionsContainer.querySelectorAll('.content_33');
            const thirdColumn = optionsColumns[optionsColumns.length - 1];
            addCustomHandles(thirdColumn.childNodes[0]);
            createOptionsPanel(thirdColumn);
        });
    }

    function onStatsPage() {
        waitForElement('form[name="userstats"]', userStatsForm => {
            attachUserStatsEvents(userStatsForm);
        });
    }

    function isUserLoggedIn() {
        return document.querySelector('[class*="_user_tools_label"]') !== null;
    }

    function getUsername() {
        return isUserLoggedIn()
            ? document.querySelector('[class*="_user_tools_label"]').innerText
            : null;
    }

    function setMainBackgroundColor(color) {
        const pageMain = document.querySelector('main');
        if (pageMain) {
            pageMain.style.backgroundColor = color;
        }
    }

    function addUserLoginEvents() {
        if (!isUserLoggedIn)
            return;

        const userLogin = document.querySelector('[class*="_login"]');
        if (userLogin.classList.contains('events_initialized'))
            return;

        userLogin.classList.add('events_initialized');
        userLogin.addEventListener('click', () => {
            setTimeout(() => {
                const userProfileOptions = document.querySelector('[class*="nav_profile_load"] ul');
                if (userProfileOptions) {
                    const li = document.createElement('li');
                    userProfileOptions.insertBefore(li, userProfileOptions.childNodes[5]);
                    const journalLink = document.createElement('a');
                    journalLink.href = '#';
                    journalLink.classList.add('link_orange');
                    journalLink.innerText = 'Journal';
                    journalLink.addEventListener('click', () => openJournalDialog());
                    li.appendChild(journalLink);
                }
            }, 100);
        });
    }

    function addGameUserStats(container) {
        const refBox = container.querySelector('#tool_community + div');
        const box = document.createElement('div');
        box.id = ID_PREFIX + 'RA_stats';
        box.classList.add('in', 'back_secondary', 'shadow_box');
        container.insertBefore(box, refBox);

        const title = document.createElement('h4');
        title.classList.add('up0YlW_tool_header', 'back_clear', 'center');
        title.innerText = 'User Stats';
        box.appendChild(title);

        const tabsRow = document.createElement('div');
        tabsRow.id = ID_PREFIX + 'tabs_row';
        tabsRow.classList.add();
        tabsRow.style.display = 'flex';
        tabsRow.style.gap = '8px';
        box.appendChild(tabsRow);

        const tabsContent = document.createElement('div');
        tabsContent.id = ID_PREFIX + 'tabs_content';
        tabsContent.classList.add();
        tabsContent.style.display = 'flex';
        tabsContent.style.flexDirection = 'column';
        box.appendChild(tabsContent);

        addGameSessionsStats(tabsRow, tabsContent);
        addGameProgress(tabsRow, tabsContent);
    }

    function createTabsRowTab(active, id, label, title) {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.classList.add('form_button', 'form_blue', active ? 'primary' : 'secondary');
        tab.innerText = label;
        tab.title = title;
        tab.dataset.id = id;
        tab.addEventListener('click', () => {
            document.getElementById(ID_PREFIX + 'tabs_row').querySelectorAll('button').forEach(b => {
                b.classList.remove('primary');
                b.classList.add('secondary');
            });
            tab.classList.remove('secondary');
            tab.classList.add('primary');

            document.getElementById(ID_PREFIX + 'tabs_content').querySelectorAll('.wrapper').forEach(wrapper => {
                wrapper.style.display = wrapper.id === id ? 'flex' : 'none';
            });
        });
        return tab;
    }

    function createTabsContentWrapper(active, id) {
        const wrapper = document.createElement('div');
        wrapper.id = id;
        wrapper.classList.add('wrapper', 'in', 'back_primary', 'shadow_box');
        wrapper.style.display = active ? 'flex' : 'none';
        wrapper.style.flexDirection = 'column';
        return wrapper;
    }

    function createWrapperDataRow(title, content, helpText) {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.flexDirection = 'row';
        row.style.gap = '8px';
        row.style.alignItems = 'center';
        row.style.justifyContent = 'space-between';

        const label = document.createElement('strong');
        label.innerText = title;
        row.appendChild(label);

        if (helpText) {
            const helpBox = document.createElement('span');
            helpBox.classList.add('up0YlW_submit_info', 'global_padding_big', 'back_secondary', 'shadow_box');
            helpBox.style.display = 'none';
            helpBox.style.transform = 'translateY(40px)';
            helpBox.innerText = helpText;

            const helpBtn = document.createElement('div');
            helpBtn.classList.add('help_icon', 'text_blue');
            helpBtn.innerText = '?';
            helpBtn.addEventListener('mouseover', () => { helpBox.style.display = 'block'; });
            helpBtn.addEventListener('mouseleave', () => { helpBox.style.display = 'none'; });
            helpBtn.addEventListener('click', () => { helpBox.style.display = helpBox.style.display === 'block' ? 'none' : 'block' });

            row.appendChild(helpBtn);
            row.appendChild(helpBox);
        }

        if (typeof content === 'string') {
            const text = document.createElement('span');
            text.innerText = content;
            row.appendChild(text);
        } else
            row.appendChild(content);

        return row;
    }

    function createDivider() {
        const divider = document.createElement('div');
        divider.classList.add('up0YlW_divider');
        divider.style.marginBottom = '8px';
        return divider;
    }

    async function addGameSessionsStats(tabsRow, tabsContent) {
        const tabId = 'TAB_GAME_SESSIONS';
        tabsRow.appendChild(createTabsRowTab(true, tabId, 'Sessions', 'Game sessions'));
        const wrapper = createTabsContentWrapper(true, tabId);
        tabsContent.appendChild(wrapper);

        const game = createGameFromPageData(document);
        const sessions = (await loadSessions()).filter(session => session.game.link === game.link);

        if (sessions.length === 0) {
            const noSessionsMsg = document.createElement('p');
            noSessionsMsg.innerText = 'There are no sessions logged for this game yet.';
            wrapper.appendChild(noSessionsMsg);
            return;
        }

        const sessionsCount = document.createElement('span');
        sessionsCount.innerText = sessions.length;
        wrapper.appendChild(createWrapperDataRow('Count', sessionsCount));

        let totalTime = 0;
        sessions.forEach(session => totalTime += session.duration);
        const d = formatDuration(totalTime / 1000);
        const sessionsDuration = document.createElement('span');
        sessionsDuration.innerText = d.h + 'h ' + d.m + 'm ' + d.s + 's';
        wrapper.appendChild(createWrapperDataRow('Duration', sessionsDuration));

        const avgD = formatDuration((totalTime / sessions.length) / 1000);
        const avgDuration = document.createElement('span');
        avgDuration.innerText = avgD.h + 'h ' + avgD.m + 'm ' + avgD.s + 's';
        wrapper.appendChild(createWrapperDataRow('Avg. duration', avgDuration));

        const lastSession = document.createElement('span');
        lastSession.innerText = formatDate(sessions[sessions.length - 1].date);
        wrapper.appendChild(createWrapperDataRow('Last', lastSession));
    }

    function addGameProgress(tabsRow, tabsContent) {
        const tabId = 'TAB_GAME_PROGRESS';
        tabsRow.appendChild(createTabsRowTab(false, tabId, 'Progress', 'Game progress'));
        const wrapper = createTabsContentWrapper(false, tabId);
        tabsContent.appendChild(wrapper);

        addGameProgressTracker(wrapper);
        addGameRAProgress(wrapper);
    }

    function openEditCounterDialog(game, counter) {
        if (!counter)
            counter = new CounterTracker(game.link, '', 0, null, null, 1);

        const content = document.createElement('div');

        const nameInput = document.createElement('input');
        nameInput.classList.add('fom_text', 'back_form');
        nameInput.placeholder = 'name';
        nameInput.style.flex = '1';
        nameInput.value = counter.name;
        content.appendChild(createWrapperDataRow(
            'Counter name',
            nameInput
        ));

        const valueInput = document.createElement('input');
        valueInput.classList.add('fom_text', 'back_form');
        valueInput.placeholder = 'value';
        valueInput.style.flex = '1';
        valueInput.type = 'number';
        valueInput.value = counter.value;
        content.appendChild(createWrapperDataRow(
            'Initial value',
            valueInput
        ));

        const minInput = document.createElement('input');
        minInput.classList.add('fom_text', 'back_form');
        minInput.placeholder = 'min';
        minInput.style.flex = '1';
        minInput.type = 'number';
        minInput.value = counter.min;
        content.appendChild(createWrapperDataRow(
            'Min value',
            minInput
        ));

        const maxInput = document.createElement('input');
        maxInput.classList.add('fom_text', 'back_form');
        maxInput.placeholder = 'value';
        maxInput.style.flex = '1';
        maxInput.type = 'max';
        maxInput.value = counter.max;
        content.appendChild(createWrapperDataRow(
            'Max value',
            maxInput
        ));

        const stepInput = document.createElement('input');
        stepInput.classList.add('fom_text', 'back_form');
        stepInput.placeholder = 'value';
        stepInput.style.flex = '1';
        stepInput.type = 'number';
        stepInput.min = '1';
        stepInput.value = counter.step;
        content.appendChild(createWrapperDataRow(
            'Increment',
            stepInput
        ));

        openModalDialog(
            'EDIT_COUNTER_DIALOG',
            'Edit Counter',
            content,
            [
                {
                    label: 'Ok',
                    primary: true,
                    action: () => {
                        if (!nameInput.value) {
                            showNotification('Counter name is required');
                            return;
                        }
                        if (!valueInput.value) {
                            showNotification('Set an initial value for the counter');
                            return;
                        }
                        if (minInput.value) {
                            if (Number.parseInt(minInput.value) > Number.parseInt(valueInput.value)) {
                                showNotification('Min value can not be bigger than initial value');
                                return;
                            }
                            if (maxInput.value && Number.parseInt(minInput.value) > Number.parseInt(maxInput.value)) {
                                showNotification('Min value can not be bigger than max value');
                                return;
                            }
                        }
                        if (maxInput.value) {
                            if (Number.parseInt(maxInput.value) < Number.parseInt(valueInput.value)) {
                                showNotification('Max value can not be smaller than initial value');
                                return;
                            }
                            if (minInput.value && Number.parseInt(maxInput.value) < Number.parseInt(minInput.value)) {
                                showNotification('Max value can not be smaller than min value');
                                return;
                            }
                        }
                        if (stepInput.value < 1) {
                            showNotification('Min value for Increment is 1');
                            return;
                        }

                        Object.assign(counter, {
                            name: nameInput.value,
                            value: valueInput.value,
                            min: minInput.value,
                            max: maxInput.value,
                            step: stepInput.value
                        });
                        saveCounterTracker(counter)

                        closeModalDialog();
                        location.reload();
                    }
                },
                { label: 'Cancel' }
            ]
        );
    }

    function openEditChecklistDialog(game, checklist) {
        if (!checklist)
            checklist = new ChecklistTracker(game.link, '', []);

        const content = document.createElement('div');

        const nameInput = document.createElement('input');
        nameInput.classList.add('fom_text', 'back_form');
        nameInput.placeholder = 'name';
        nameInput.style.flex = '1';
        nameInput.value = checklist.name;
        content.appendChild(createWrapperDataRow(
            'Checklist name',
            nameInput
        ));

        openModalDialog(
            'EDIT_CHECKLIST_DIALOG',
            'Edit Checklist',
            content,
            [
                {
                    label: 'Ok',
                    primary: true,
                    action: () => {
                        if (!nameInput.value) {
                            showNotification('Checklist name is required');
                            return;
                        }

                        Object.assign(checklist, { name: nameInput.value });
                        saveChecklistTracker(checklist);

                        closeModalDialog();
                        location.reload();
                    }
                },
                { label: 'Cancel' }
            ]
        );
    }

    function openChecklistTrackerDialog(checklist) {
        const open = () => openModalDialog(
            'CHECKLIST_TRACKER_DIALOG',
            checklist.name + ' Checklist',
            content,
            []
        );

        const content = document.createElement('div');
        content.style = 'display: flex; flex-direction: column; overflow: auto; maxHeight: 70vh;';

        checklist.items.forEach(item => {
            content.appendChild(item.render());
            item.eventListener = (item, event) => {
                // TODO
                console.log(event);
                debugger;
            };
        });

        const addItemBtn = document.createElement('button');
        addItemBtn.type = 'button';
        addItemBtn.classList.add('form_button', 'form_blue', 'primary');
        addItemBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add item';
        addItemBtn.addEventListener('click', () => {
            closeModalDialog();
            openEditChecklistItemDialog(
                null,
                item => {
                    open();

                    checklist.items.push(item);
                    saveChecklistTracker(checklist);

                    const itemElement = item.render();
                    content.insertBefore(itemElement, addItemBtn);
                },
                () => open()
            )
        });
        content.appendChild(addItemBtn);

        open();
    }

    function openEditChecklistItemDialog(item, onEdit, onCancel) {
        if (!item)
            item = new ChecklistItem(false, '', '', '', false);

        const content = document.createElement('div');

        const iconInput = document.createElement('input');
        iconInput.classList.add('fom_text', 'back_form');
        iconInput.placeholder = 'icon url';
        iconInput.style.flex = '1';
        iconInput.value = item.icon;
        content.appendChild(createWrapperDataRow(
            'Icon',
            iconInput
        ));

        const labelInput = document.createElement('input');
        labelInput.classList.add('fom_text', 'back_form');
        labelInput.placeholder = 'label';
        labelInput.style.flex = '1';
        labelInput.value = item.label;
        content.appendChild(createWrapperDataRow(
            'Label',
            labelInput
        ));

        const descriptionInput = document.createElement('input');
        descriptionInput.classList.add('fom_text', 'back_form');
        descriptionInput.placeholder = 'description';
        descriptionInput.style.flex = '1';
        descriptionInput.value = item.description;
        content.appendChild(createWrapperDataRow(
            'Description',
            descriptionInput
        ));

        const isSubitemInput = document.createElement('input');
        isSubitemInput.classList.add('form_checkbox');
        isSubitemInput.type = 'checkbox';
        isSubitemInput.checked = item.isSubitem;

        const cbWrapper = document.createElement('div');
        cbWrapper.style = 'display: flex; flex: 1;';
        cbWrapper.appendChild(isSubitemInput);

        content.appendChild(createWrapperDataRow(
            'Is sub-item',
            cbWrapper,
            'A sub-item will be indented to show that it is part of a group of items.'
        ));

        openModalDialog(
            'EDIT_CHECKLIST_ITEM_DIALOG',
            'Edit Item',
            content,
            [
                {
                    label: 'Ok',
                    primary: true,
                    action: () => {
                        if (!labelInput.value) {
                            showNotification('Item label is required');
                            return;
                        }

                        Object.assign(item, {
                            icon: iconInput.value,
                            label: labelInput.value,
                            description: descriptionInput.value,
                            isSubitem: isSubitemInput.checked
                        });

                        closeModalDialog();
                        onEdit(item);
                    }
                },
                { label: 'Cancel', action: () => { closeModalDialog(); onCancel(); } }
            ]
        );
    }

    function openLinkRaDialog(raLink) {
        const gameIdInput = document.createElement('input');
        gameIdInput.classList.add('form_text', 'back_form');
        gameIdInput.placeholder = 'RA Game ID';
        gameIdInput.style.flex = '1';
        gameIdInput.value = raLink;

        openModalDialog(
            'RA_LINK_DIALOG',
            'Link RetroAchievements game progress',
            createWrapperDataRow(
                'Game ID',
                gameIdInput,
                "The ID is the number that appears at the end of the game's URL on RetroAchievements."
            ),
            [
                {
                    label: 'Ok',
                    primary: true,
                    action: async () => {
                        closeModalDialog();

                        if (gameIdInput.value === '')
                            return;

                        openSpinner();
                        const raGame = await raAPI.getGame(gameIdInput.value);
                        closeSpinner();

                        if (Array.isArray(raGame) && raGame.length === 0) {
                            showNotification('Game with Id ' + gameIdInput.value + ' not found');
                            return;
                        }

                        const games = loadGames();
                        const gameLink = getEditPageGameLink();
                        let hltbGame = games.find(game => game.link === gameLink);
                        if (!hltbGame) {
                            hltbGame = createGameFromPageData(document);
                            games.push(hltbGame);
                        }
                        hltbGame.links.ra = gameIdInput.value;
                        saveGames(games);

                        showNotification(raGame.Title + ' linked.', []);
                        location.reload();
                    }
                },
                { label: 'Cancel' }
            ]
        );
    }

    function openRaProgressDialog(progress) {
        const content = document.createElement('div');
        content.style.display = 'flex';
        content.style.flexWrap = 'wrap';
        content.style.gap = '4px';
        content.style.justifyContent = 'center';
        content.style.overflow = 'auto';
        content.style.maxHeight = '70vh';

        let achievements = [];
        Object.keys(progress.Achievements).forEach(id => achievements.push(progress.Achievements[id]));
        achievements.sort((a, b) => a.DisplayOrder - b.DisplayOrder).forEach(achievement => {
            const unlocked = achievement.DateEarned !== undefined;
            const type = achievement.Type;

            const badgeWrapper = document.createElement('div');
            badgeWrapper.style.position = 'relative';
            badgeWrapper.style.width = '64px';
            badgeWrapper.style.height = '64px';
            content.appendChild(badgeWrapper);

            const badge = document.createElement('img');
            badge.style.cursor = 'pointer';
            badge.style.position = 'absolute';
            badge.src = raAPI.getBadgeUrl(achievement, unlocked);
            badge.title = achievement.Title + (unlocked ? '- Unlocked ' + achievement.DateEarned : '');
            badge.addEventListener('click', () => {
                showNotification(
                    achievement.Title + ': ' + achievement.Description,
                    [{ label: 'See on RA', action: () => window.open('https://retroachievements.org/achievement/' + achievement.ID, '_blank') }]
                );
            });
            badgeWrapper.appendChild(badge);

            if (type) {
                const typeIcon = document.createElement('i');
                typeIcon.style = 'position: absolute; bottom: 0; right: 0; width: 20px; height: 20px; line-height: 20px; text-align: center; border-top-left-radius: 4px;';
                typeIcon.classList.add('text_white');
                switch (type) {
                    case 'progression':
                        typeIcon.classList.add('back_green', 'fa-regular', 'fa-circle-check');
                        break;
                    case 'missable':
                        typeIcon.classList.add('back_red', 'fa-solid', 'fa-exclamation');
                        break;
                    case 'win_condition':
                        typeIcon.classList.add('back_yellow', 'fa-solid', 'fa-medal');
                        break;
                }
                badgeWrapper.appendChild(typeIcon);
            }
        });

        openModalDialog(
            'RA_PROGRESS_DIALOG',
            progress.Title + ' Achievements',
            content,
            []
        );
    }

    async function addGameProgressTracker(wrapper) {
        const optionsList = document.createElement('div');
        optionsList.classList.add('in', 'back_secondary', 'shadow_box');
        optionsList.style = 'position: absolute; top: 32px; left: 0; width: max-content; display: none; flex-direction: column; gap: 4px;';

        const toggleOptionsList = () => { optionsList.style.display = optionsList.style.display === 'none' ? 'flex' : 'none'; };
        const closeOptionsList = () => { optionsList.style.display = 'none'; };

        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.classList.add('form_button', 'form_blue', 'primary');
        addBtn.innerHTML = '<i class="fa-solid fa-plus"></i> Add progress tracker';
        addBtn.style.position = 'relative';
        addBtn.style.marginBottom = '8px';
        addBtn.addEventListener('click', () => toggleOptionsList());
        wrapper.appendChild(addBtn);
        addBtn.appendChild(optionsList);

        const createOptionButton = (iconImg, iconFA, label, action) => {
            const optBtn = document.createElement('button');
            optBtn.type = 'button';
            optBtn.classList.add('form_button', 'form_blue', 'secondary');
            optBtn.style = 'display: flex; align-items: center; gap: 8px;';
            let html = '';
            if (iconImg)
                html += '<img src="' + iconImg + '" style="height: 23px;"> ';
            if (iconFA)
                html += '<i class="' + iconFA + '"></i> ';
            html += label;
            optBtn.innerHTML = html;
            optBtn.addEventListener('click', event => {
                event.stopPropagation();
                action();
                closeOptionsList();
            });
            optionsList.appendChild(optBtn);
        }

        const game = await findGame(getEditPageGameLink());
        if (!game)
            return;

        createOptionButton(null, 'fa-solid fa-bars-progress', 'Counter', () => openEditCounterDialog(game, null));
        createOptionButton(null, 'fa-solid fa-list-check', 'Checklist', () => openEditChecklistDialog(game, null));

        if (!game.links.ra) {
            createOptionButton('https://api-docs.retroachievements.org/logo.webp', null, 'RetroAchievements', () => {
                const username = options.retroAchievements.username;
                const apiKey = options.retroAchievements.apiKey;
                if (username === '' || apiKey === '') {
                    showNotification('You need to Link your RetroAchievements account in Options >> Handles before using this feature.');
                    return;
                }
                openLinkRaDialog(null);
            });
        }


        const counters = loadCounterTrackers().filter(c => c.gameLink === game.link);
        if (counters.length > 0) {
            wrapper.appendChild(createDivider());

            const countersTitle = document.createElement('h3');
            countersTitle.innerHTML = '<i class="fa-solid fa-bars-progress"></i> Counters';
            wrapper.appendChild(countersTitle);

            counters.forEach(counter => counter.render(wrapper));
        }

        const checklists = loadChecklistTrackers().filter(c => c.gameLink === game.link);
        if (checklists.length > 0) {
            wrapper.appendChild(createDivider());

            const checklistsTitle = document.createElement('h3');
            checklistsTitle.innerHTML = '<i class="fa-solid fa-list-check"></i> Checklists';
            wrapper.appendChild(checklistsTitle);

            checklists.forEach(checklist => checklist.render(wrapper));
        }
    }

    async function addGameRAProgress(wrapper) {
        const username = options.retroAchievements.username;
        const apiKey = options.retroAchievements.apiKey;
        if (username === '' || apiKey === '') {
            wrapper.appendChild(createWrapperDataRow('RA', 'Link your RetroAchievements account in Options >> Handles'));
            return;
        }

        if (!raAPI)
            raAPI = new RA_API(username, apiKey);

        if (!raAPI.loggedIn && !await raAPI.login()) {
            showNotification('RetroAchievements: Invalid username or API key.');
            wrapper.appendChild(createWrapperDataRow('RA', 'Link your RetroAchievements account in Options >> Handles'));
            return;
        }

        const game = await findGame(getEditPageGameLink());
        if (game && game.links.ra) {
            openSpinner();
            const progress = await raAPI.getGameProgress(game.links.ra);
            closeSpinner();

            wrapper.appendChild(createDivider());

            const toolbar = document.createElement('div');
            toolbar.style.display = 'flex';
            toolbar.style.gap = '8px';
            toolbar.style.justifyContent = 'space-between';
            toolbar.style.marginBottom = '8px';
            wrapper.appendChild(toolbar);

            const icon = document.createElement('img');
            icon.src = 'https://api-docs.retroachievements.org/logo.webp';
            icon.style.height = '23px';
            icon.style.cursor = 'pointer';
            icon.title = "Open game's page on RetroAchievements";
            icon.addEventListener('click', () => window.open('https://retroachievements.org/game/' + game.links.ra, '_blank'));
            toolbar.appendChild(icon);

            const spacer = document.createElement('div');
            spacer.style.flex = '1';
            toolbar.appendChild(spacer);

            const progressBtn = document.createElement('img');
            progressBtn.classList.add('FnTDZq_option_detail');
            progressBtn.src = 'https://howlongtobeat.com/img/icon_expand.png';
            progressBtn.title = 'View Achievements progress';
            progressBtn.style.height = '23px';
            progressBtn.addEventListener('click', () => openRaProgressDialog(progress));
            toolbar.appendChild(progressBtn);

            const editBtn = document.createElement('img');
            editBtn.src = 'https://howlongtobeat.com/img/icon_edit.png';
            editBtn.title = 'Edit RetroAchievements link';
            editBtn.style.height = '23px';
            editBtn.addEventListener('click', () => openLinkRaDialog(game.links.ra));
            toolbar.appendChild(editBtn);

            const removeBtn = document.createElement('img');
            removeBtn.src = 'https://howlongtobeat.com/img/icon_delete.png';
            removeBtn.title = 'Delete RetroAchievements link';
            removeBtn.style.height = '23px';
            removeBtn.addEventListener('click', () => {
                openModalDialog(
                    'DELETE_RA_LINK_DIALOG',
                    'Are you sure you want to unlink this game?',
                    null,
                    [
                        {
                            label: 'Ok', primary: true,
                            action: () => {
                                const games = loadGames();
                                const gameToUnlink = games.find(g => g.link === game.link);
                                gameToUnlink.links.ra = null;
                                saveGames(games);
                                location.reload();
                            }
                        },
                        { label: 'cancel' }
                    ]);
            });
            toolbar.appendChild(removeBtn);

            const mastered = progress.NumAchievements === progress.NumAwardedToUserHardcore;
            const completed = progress.NumAchievements === progress.NumAwardedToUser;
            const mastering = progress.NumAwardedToUserHardcore > 0;

            const progressContainer = document.createElement('div');
            progressContainer.style.display = 'flex';
            progressContainer.style.flexDirection = 'row';
            progressContainer.style.alignItems = 'center'
            wrapper.appendChild(progressContainer);

            const progressBar = document.createElement('div');
            progressBar.style = 'flex: 1; display:flex; background: #09090b; height: 4px; border-top-left-radius: 4px; border-bottom-left-radius: 4px; overflow: hidden;';
            progressContainer.appendChild(progressBar);

            const bar = document.createElement('div');
            let barStyle = 'height: 4px;';
            barStyle += 'background: ' + (mastering ? 'linear-gradient(90deg, #f59e0b, gold)' : '#737373') + ';';
            barStyle += 'width: ' + (mastering ? progress.UserCompletionHardcore : progress.UserCompletion) + ';';

            bar.style = barStyle;
            progressBar.appendChild(bar);

            const progressIndicator = document.createElement('div');
            progressIndicator.title = 'Unfinished';
            let indicatorStyle = 'width: 20px; height: 20px; border-radius: 50%; background-color: #161616; border: solid 2px #2a2a2a;';
            if (mastered) {
                progressIndicator.title = 'Mastered';
                indicatorStyle += 'border-color: gold; background: radial-gradient(ellipse, gold, transparent);';
            } else if (completed) {
                progressIndicator.title = 'Completed';
                indicatorStyle += 'border-color: gold';
            }
            progressIndicator.style = indicatorStyle;
            progressContainer.appendChild(progressIndicator);

            wrapper.appendChild(createWrapperDataRow(
                'Progress',
                (mastering ? progress.NumAwardedToUserHardcore : progress.NumAwardedToUser) + ' of ' + progress.NumAchievements
            ));

            const d = formatDuration(progress.UserTotalPlaytime);
            wrapper.appendChild(createWrapperDataRow('Playtime', d.h + 'h ' + d.m + 'm'));
        }
    }

    function customizeProgressTimer(progressTimer) {
        // Custom classes
        progressTimer.classList.remove('mobile_hide');

        // Custom events
        let timerInterval = null;

        const pageTitle = document.querySelector('title');
        const pageTitleText = pageTitle.innerText;

        const progressText = progressTimer.querySelector('.form_text.back_dark.center');

        const startBtn = progressTimer.querySelector('.form_button.back_red');
        startBtn.addEventListener('click', () => {
            if (!timerInterval) {
                editPage.progressTimer.timerPaused = false;
                timerInterval = setInterval(() => {
                    pageTitle.innerText = progressText.innerText + ' | ' + pageTitleText;
                    editPage.progressTimer.timerRunning = true;
                    setMainBackgroundColor(editPage.progressTimer.timerPaused ? 'rgba(203, 58, 59, 0.6)' : 'rgba(61, 169, 73, 0.6)');
                }, 500);
                console.log('Timer running');
            } else {
                editPage.progressTimer.timerPaused = !editPage.progressTimer.timerPaused;
                console.log('Timer ' + (editPage.progressTimer.timerPaused ? 'paused' : 'running'));
            }
        });

        const onTimerStop = () => {
            clearInterval(timerInterval);
            timerInterval = null;
            pageTitle.innerText = pageTitleText;
            editPage.progressTimer.timerRunning = false;
            editPage.progressTimer.timerPaused = false;
            setMainBackgroundColor('transparent');
            console.log('Timer stopped');
        };
        const addBtn = progressTimer.querySelector('.form_button.form_blue.primary');
        addBtn.addEventListener('click', onTimerStop);
        const resetBtn = progressTimer.querySelector('.form_button.form_blue.secondary');
        resetBtn.addEventListener('click', onTimerStop);
    }

    function getCurrentProgressInSeconds(currentProgressElement) {
        const inputs = currentProgressElement.querySelectorAll('input');
        const hours = inputs[0].value !== '' ? Number.parseInt(inputs[0].value) : 0;
        const minutes = inputs[1].value !== '' ? Number.parseInt(inputs[1].value) : 0;
        const seconds = inputs[2].value !== '' ? Number.parseInt(inputs[2].value) : 0;
        return (hours * 3600) + (minutes * 60) + seconds;
    }

    function getGameLists() {
        return {
            playing: document.querySelector('#list_p').checked,
            backlog: document.querySelector('#list_b').checked,
            replays: document.querySelector('#list_r').checked,
            completed: document.querySelector('#list_cp').checked,
            retired: document.querySelector('#list_rt').checked,
            custom1: { in: document.querySelector('#list_c')?.checked || false, name: document.querySelector('#list_c')?.parentElement.innerText || '' },
            custom2: { in: document.querySelector('#list_c2')?.checked || false, name: document.querySelector('#list_c2')?.parentElement.innerText || '' },
            custom3: { in: document.querySelector('#list_c3')?.checked || false, name: document.querySelector('#list_c3')?.parentElement.innerText || '' },
        };
    }

    function compareGameLists(from, to) {
        const extractLists = obj => {
            const lists = [];

            if (obj.playing) lists.push('p');
            if (obj.backlog) lists.push('b');
            if (obj.replays) lists.push('r');
            if (obj.completed) lists.push('cp');
            if (obj.retired) lists.push('rt');

            for (const custom of [obj.custom1, obj.custom2, obj.custom3]) {
                if (custom.in) lists.push(custom.name);
            }

            return lists;
        };

        const fromLists = extractLists(from);
        const toLists = extractLists(to);

        return fromLists.length === toLists.length &&
            fromLists.every((v, i) => v === toLists[i])
            ? null
            : { from: fromLists, to: toLists };
    }

    function getGameScore() {
        return Number.parseInt(document.querySelector('select[name="review.score"]')?.value || 0);
    }

    function getEditPageGameLink() {
        const linkParts = window.location.href.split('/');
        return linkParts[linkParts.length - 1].replace(/[^0-9]/g, '');
    }

    function createGameFromPageData(doc, gameLink) {
        const imageElement = doc.querySelector('#tool_community img');
        const imgParts = imageElement ? imageElement.src.split('/') : [];
        const title = doc.querySelector('input[name="title"]')
            ? doc.querySelector('input[name="title"]').value
            : doc.querySelector('meta[property="og:title"]').content.split(' - ')[0];
        return new Game(
            title,
            gameLink ? gameLink : getEditPageGameLink(),
            imgParts.length > 0 ? imgParts[imgParts.length - 1].split('?')[0] : ''
        );
    }

    function formatDuration(seconds) {
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return { h: hours, m: minutes, s: Math.floor(seconds % 60) };
    }

    function formatDate(date) {
        return date.getDate() + '-' + (date.getMonth() + 1) + '-' + date.getFullYear();
    }

    function addGameEditEvents(currentProgressElement) {
        editPage.currentProgress = getCurrentProgressInSeconds(currentProgressElement);
        editPage.lists = getGameLists();
        editPage.score = getGameScore();

        const saveBtn = document.querySelector('.global_padding_big.form_blue');
        saveBtn.addEventListener('click', () => {
            const savedProgress = getCurrentProgressInSeconds(currentProgressElement);
            const totalSeconds = savedProgress - editPage.currentProgress;

            const savedLists = getGameLists();
            const listsFromTo = compareGameLists(editPage.lists, savedLists);

            const savedScore = getGameScore();
            const scoreFromTo = savedScore !== editPage.score ? { from: editPage.score, to: savedScore } : null;

            if (totalSeconds <= 0 && !listsFromTo && !scoreFromTo)
                return;

            const game = createGameFromPageData(document, null);
            const duration = formatDuration(totalSeconds);
            const editLink = window.location.href;
            if (totalSeconds > 0)
                showNotification('Game: ' + game.title + ' - Session duration: ' + duration.h + 'h&nbsp;' + duration.m + 'm&nbsp;' + duration.s + 's', [
                    { label: 'Open Journal', action: () => openJournalDialog() },
                    { label: 'Back to Edit', action: () => { setTimeout(() => { window.location.href = editLink; }, 1000); } }
                ]);
            else
                showNotification('Game: ' + game.title + ' - Game data updated', [
                    { label: 'Open Journal', action: () => openJournalDialog() },
                    { label: 'Back to Edit', action: () => { setTimeout(() => { window.location.href = editLink; }, 1000); } }
                ]);

            if (options.journalEnabled)
                addSession(new Session(
                    game,
                    new Date(new Date().getTime() - (totalSeconds * 1000)),
                    totalSeconds * 1000,
                    listsFromTo,
                    scoreFromTo
                ));
        });
    }

    function saveFile(fileName, data, type) {
        const blob = new Blob([data], { type: type });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
    }

    function exportGamesList() {
        waitForElement('select[aria-label="View Options"]', viewOptions => {
            viewOptions.value = 'list';
            viewOptions.dispatchEvent(new Event('change', { bubbles: true }));

            waitForElement('#user_games .in > div', gamesList => {
                const fieldGame = document.querySelector('#' + ID_PREFIX + 'field_game').checked;
                const fieldPlatform = document.querySelector('#' + ID_PREFIX + 'field_platform').checked;
                const fieldProgress = document.querySelector('#' + ID_PREFIX + 'field_progress').checked;
                const fieldRating = document.querySelector('#' + ID_PREFIX + 'field_rating').checked;

                let csv = '';
                if (fieldGame) {
                    csv += 'Game;';
                }
                if (fieldPlatform) {
                    csv += 'Platform;';
                }
                if (fieldProgress) {
                    csv += 'Progress';
                }
                if (fieldRating) {
                    csv += 'Rating;';
                }
                csv += '\n';


                const rows = gamesList.querySelectorAll('.spreadsheet > div');

                rows.forEach(row => {
                    const columns = row.querySelectorAll('div');

                    if (fieldGame) {
                        csv += columns[0].querySelector('a').innerText + ';';
                    }
                    if (fieldPlatform) {
                        csv += columns[0].querySelector('span').innerText + ';';
                    }
                    if (fieldProgress) {
                        csv += columns[1].innerText + ';';
                    }
                    if (fieldRating) {
                        csv += columns[2].innerText + ';';
                    }

                    csv += '\n';
                });

                saveFile('games-' + currentPage[3] + '.csv', csv, 'text/csv');
            }, 20);
        }, 20);
    }

    function toggleExportFields() {
        const fieldsBtn = document.querySelector('#' + ID_PREFIX + 'fields_btn');
        const fields = document.querySelector('#' + ID_PREFIX + 'fields');
        if (fields.style.display === 'none') {
            fieldsBtn.innerText = '^';
            fields.style.display = 'flex';
        } else {
            fields.style.display = 'none';
            fieldsBtn.innerText = 'v';
        }
    }

    function showNotification(notificationText, actions) {
        if (!notificationsContainer) {
            notificationsContainer = document.createElement('div');
            notificationsContainer.id = ID_PREFIX + 'notifications_container';
            let style = 'position: fixed; z-index: 1;';
            style += 'bottom: 0; left: 0; width: 100%;';
            style += 'display: flex; flex-direction: column; gap: 8px;';
            style += 'align-items: center; padding-bottom: 8px;';
            style += 'background: linear-gradient(0deg, black, transparent)';
            notificationsContainer.style = style;

            document.body.appendChild(notificationsContainer);
        }

        const notification = document.createElement('div');
        notification.id = ID_PREFIX + 'notification_' + (new Date().getTime());
        notification.classList.add('head_padding', 'back_pink');
        let style = 'width: 80%; cursor: pointer; display: flex; gap: 8px 16px; flex-wrap: wrap; align-items: center;';
        notification.style = style;
        notification.addEventListener('click', () => {
            notification.remove();
            if (notificationsContainer.childNodes.length === 0) {
                notificationsContainer.remove();
                notificationsContainer = null;
            }
        });
        notificationsContainer.appendChild(notification);

        const text = document.createElement('h3');
        text.classList.add('center');
        text.style = 'flex: 1; min-width: 300px;';
        text.innerHTML = notificationText;
        notification.appendChild(text);

        const actionsContainer = document.createElement('div');
        actionsContainer.style = 'display: flex; gap: 8px; flex-wrap: wrap';
        notification.appendChild(actionsContainer);

        if (actions)
            actions.forEach(action => {
                const actionBtn = document.createElement('button');
                actionBtn.innerText = action.label;
                actionBtn.classList.add('form_blue', 'secondary');
                actionBtn.style = 'cursor: pointer; height: fit-content;';
                actionBtn.addEventListener('click', () => action.action());
                actionsContainer.appendChild(actionBtn);
            });
    }

    function openSpinner() {
        if (spinnerContainer)
            return;

        spinnerContainer = document.createElement('div');
        spinnerContainer.id = ID_PREFIX + 'spinner';

        let style = 'position: fixed;';
        style += 'width: 100%; height: 100vh;';
        style += 'top: 0; left: 0;';
        style += 'background: rgba(0, 0, 0, 0.5);';
        style += 'display: flex; justify-content: center; align-items: center;';

        spinnerContainer.style = style;
        document.body.appendChild(spinnerContainer);

        let spinner = document.createElement('div');
        spinner.classList.add('loading_bar');
        spinnerContainer.appendChild(spinner);
    }

    function closeSpinner() {
        if (!spinnerContainer)
            return;

        spinnerContainer.remove();
        spinnerContainer = null;
    }

    function openModalDialog(id, title, content, actionButtons) {
        if (modalDialogContainer)
            return;

        modalDialogContainer = document.createElement('div');
        modalDialogContainer.id = id;

        let style = 'position: fixed;';
        style += 'width: 100%; height: 100vh;';
        style += 'top: 0; left: 0;';
        style += 'background: rgba(0, 0, 0, 0.5);';
        style += 'display: flex; justify-content: center; align-items: center;';

        modalDialogContainer.style = style;
        modalDialogContainer.addEventListener('click', () => closeModalDialog());
        document.body.appendChild(modalDialogContainer);

        const dialogContent = document.createElement('div');
        dialogContent.classList.add('content_50');
        dialogContent.addEventListener('click', event => {
            event.stopPropagation();
        });
        modalDialogContainer.appendChild(dialogContent);

        const dialog = document.createElement('div');
        dialog.classList.add('in', 'back_primary', 'shadow_box');
        dialog.style.maxHeight = '90vh';
        dialogContent.appendChild(dialog);

        const header = document.createElement('h3');
        header.classList.add('head_padding', 'back_orange', 'center');
        header.style = 'display: flex; justify-content: space-between;';
        dialog.appendChild(header);

        const headerText = document.createElement('span');
        headerText.innerText = title;
        headerText.style.flex = '1';
        header.appendChild(headerText);

        const closeBtn = document.createElement('button');
        closeBtn.style.width = '30px';
        closeBtn.style.height = '30px';
        closeBtn.innerText = 'X';
        closeBtn.addEventListener('click', () => closeModalDialog());
        header.appendChild(closeBtn);

        if (content) {
            content.classList.add('content_100');
            dialog.appendChild(content);
        }

        const actions = document.createElement('div');
        actions.classList.add('content_100');
        actions.style.display = 'flex';
        actions.style.flexDirection = 'row';
        actions.style.gap = '8px';
        actions.style.justifyContent = 'flex-end';
        dialog.appendChild(actions);

        actionButtons.forEach(ac => {
            const btn = document.createElement('button');
            btn.type = 'button';

            if (ac.primary)
                btn.classList.add('form_button', 'form_blue', 'primary');
            else
                btn.classList.add('form_button', 'secondary');

            btn.innerText = ac.label;
            btn.addEventListener('click', () => {
                if (ac.action)
                    ac.action();
                else
                    closeModalDialog();
            });
            actions.appendChild(btn);
        });
    }

    function closeModalDialog() {
        if (!modalDialogContainer)
            return;

        modalDialogContainer.remove();
        modalDialogContainer = null;
    }

    function loadGames() {
        const gamesRaw = localStorage.getItem(ID_PREFIX + 'games');
        return gamesRaw
            ? JSON.parse(gamesRaw).map(g => Object.assign(new Game(), g))
            : [];
    }

    function saveGames(games) {
        localStorage.setItem(ID_PREFIX + 'games', JSON.stringify(games));
    }

    function loadCounterTrackers() {
        const countersRaw = localStorage.getItem(ID_PREFIX + 'counter_trackers');
        return countersRaw
            ? JSON.parse(countersRaw).map(c => Object.assign(new CounterTracker(), c))
            : [];
    }

    function saveCounterTrackers(counters) {
        localStorage.setItem(ID_PREFIX + 'counter_trackers', JSON.stringify(counters));
    }

    function saveCounterTracker(counter) {
        const counters = loadCounterTrackers();
        const savedCounter = counters.find(c => c.id === counter.id);
        if (!savedCounter)
            counters.push(counter);
        else
            Object.assign(savedCounter, counter);

        saveCounterTrackers(counters);
    }

    function loadChecklistTrackers() {
        const checklistsRaw = localStorage.getItem(ID_PREFIX + 'checklist_trackers');
        return checklistsRaw
            ? JSON.parse(checklistsRaw).map(c => {
                const checklist = Object.assign(new ChecklistTracker(), c);
                checklist.items = (c.items ?? []).map(item =>
                    Object.assign(new ChecklistItem(), item)
                );
                return checklist;
            })
            : [];
    }

    function saveChecklistTrackers(checklists) {
        localStorage.setItem(ID_PREFIX + 'checklist_trackers', JSON.stringify(checklists));
    }

    function saveChecklistTracker(checklist) {
        const checklists = loadChecklistTrackers();
        const savedChecklist = checklists.find(c => c.id === checklist.id);
        if (!savedChecklist)
            checklists.push(checklist);
        else
            Object.assign(savedChecklist, checklist);

        saveChecklistTrackers(checklists);
    }

    async function findGame(gameLink) {
        const game = loadGames().find(game => game.link === gameLink);
        if (game)
            return game;

        const response = await fetch('https://howlongtobeat.com/submit/edit/' + gameLink);
        const html = await response.text();
        const domParser = new DOMParser();
        const doc = domParser.parseFromString(html, 'text/html');
        return createGameFromPageData(doc, gameLink);
    }

    function compressSessions(sessions) {
        return sessions.map(session => new Session(
            session.game.link,
            session.date.getTime(),
            session.duration,
            session.lists,
            session.score ? (session.score.from + '|' + session.score.to) : null
        ));
    }

    async function decompressSessions(sessions) {
        return await Promise.all(
            sessions.map(async (session) => {
                const game = await findGame(session.game);
                const score = session.score ? {
                    from: Number.parseInt(session.score.split('|')[0]),
                    to: Number.parseInt(session.score.split('|')[1]),
                } : null;
                return new Session(
                    game,
                    new Date(session.date),
                    session.duration,
                    session.lists || null,
                    score
                );
            })
        );
    }

    async function loadSessions() {
        const sessionsRaw = localStorage.getItem(ID_PREFIX + 'sessions');
        const sessions = sessionsRaw ? JSON.parse(sessionsRaw) : [];
        return await decompressSessions(sessions);
    }

    function saveSessions(sessions) {
        const games = loadGames();
        sessions.sort((a, b) => a.date.getTime() - b.date.getTime())
            .forEach(session => {
                if (!games.find(game => game.link === session.game.link))
                    games.push(session.game);
            });
        saveGames(games);

        localStorage.setItem(
            ID_PREFIX + 'sessions',
            JSON.stringify(compressSessions(sessions))
        );
    }

    async function addSession(session) {
        await loadSessions().then(sessions => {
            sessions.push(session);
            saveSessions(sessions);
        });
    }

    function loadSessionsToRemove() {
        const toRemove = localStorage.getItem(ID_PREFIX + 'sessions-to-remove');
        return toRemove ? JSON.parse(toRemove) : [];
    }

    function saveSessionsToRemove(toRemove) {
        localStorage.setItem(
            ID_PREFIX + 'sessions-to-remove',
            JSON.stringify(toRemove)
        );
    }

    async function removeSession(session) {
        let sessionRemoved = false;
        await loadSessions().then(sessions => {
            const index = sessions.findIndex(s => s.game.link === session.game.link && s.date.getTime() === session.date.getTime());
            if (index !== -1) {
                sessions.splice(index, 1);
                saveSessions(sessions);
                const toRemove = loadSessionsToRemove();
                toRemove.push({ link: session.game.link, date: session.date.getTime() });
                saveSessionsToRemove(toRemove);
                sessionRemoved = true;
            }
        });
        return sessionRemoved;
    }

    async function exportJournal() {
        await loadSessions().then(sessions => {
            saveFile('journal.json', JSON.stringify(sessions), 'text/json');
            showNotification('Journal data has been exported to journal.json');
        });
    }

    async function importJournal(importMode) {
        const errorMessage = 'File is invalid or data is corrupt';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.accept = '.json';
        fileInput.addEventListener('change', () => {
            const file = fileInput.files?.[0];
            if (!file) {
                showNotification('Select a valid file');
                return;
            }

            const reader = new FileReader();
            reader.readAsText(file, 'UTF-8');
            reader.onload = async ({ target }) => {
                const text = target.result;
                try {
                    const journal = JSON.parse(text).map(entry => new Session(
                        entry.game,
                        new Date(entry.date),
                        entry.duration,
                        entry.lists,
                        entry.score
                    ));

                    switch (importMode) {
                        case 'overwrite':
                            saveSessions(journal);
                            showNotification('Journal data has been imported successfully.');
                            reloadJournalDialog();
                            break;
                        case 'merge':
                            const newEntries = await mergeJournals(journal);
                            showNotification(newEntries + ' new entries added to the Journal.');
                            reloadJournalDialog();
                            break;
                    }
                } catch (error) {
                    showNotification(errorMessage);
                }
            };
            reader.onerror = () => {
                showNotification(errorMessage);
            };
        });
        fileInput.click();
    }

    async function mergeJournals(journalToMerge) {
        const sessions = await loadSessions();
        const mergedSessions = await loadSessions();
        let newEntries = 0;
        journalToMerge.forEach(entry => {
            if (!sessions.find(s => s.game.link === entry.game.link && s.date.getTime() === entry.date.getTime())) {
                mergedSessions.push(entry);
                newEntries++;
            }
        });
        saveSessions(mergedSessions);
        return newEntries;
    }

    async function syncJournal() {
        openSpinner();
        showNotification('Syncing Journal data...');
        fetchSyncJournalData(async (sessions, sessionsToRemove) => {
            if (sessions) {
                const decompressedSessions = await decompressSessions(sessions);
                const newEntries = await mergeJournals(decompressedSessions);
                if (newEntries > 0)
                    showNotification(newEntries + ' new entries added to the Journal');
            }
            if (sessionsToRemove && sessionsToRemove.length > 0) {
                let removedEntries = 0;
                sessionsToRemove.forEach(async toRemove => {
                    const removed = await removeSession(new Session(
                        new Game('', toRemove.link, null),
                        new Date(toRemove.date),
                        0
                    ));
                    if (removed)
                        removedEntries++;
                });
                saveSessionsToRemove([]);
                if (removedEntries > 0)
                    showNotification(removedEntries + ' entries removed from the Journal');
            }
            loadSessions().then(loadedSessions => pushSyncJournalData(loadedSessions, () => {
                showNotification('Journal data synchronized successfully.');
                reloadJournalDialog();
                closeSpinner();
            }));
        });
    }

    function fetchSyncJournalData(onFetch) {
        const user = getUsername();
        const url = 'https://howlongtobeat.com/user/' + user + '/pm/' + user;
        fetch(url, { method: 'GET' })
            .then(response => response.text())
            .then(data => {
                const startSearchString = '<script id="__NEXT_DATA__" type="application/json">';
                const jsonStart = data.indexOf(startSearchString);
                const jsonEnd = data.indexOf('</script>', jsonStart);
                const parsedJson = JSON.parse(data.substring(jsonStart + startSearchString.length, jsonEnd));
                const pms = parsedJson.props.pageProps.userPMs;
                if (pms.length == 0) {
                    onFetch(null);
                    return;
                }
                // It is assumed that there is only one PM containing the data
                const pm = JSON.parse(pms[0].pm_message);
                onFetch(pm.journal, pm.sessionsToRemove);
            });
    }

    function pushSyncJournalData(sessions, onPush) {
        // First delete existing data
        fetch('https://howlongtobeat.com/api/user/pm/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json;charset=utf-8' },
            body: JSON.stringify({ conversationWith: getUsername() })
        }).then(() => {
            fetch('https://howlongtobeat.com/api/user/pm/send', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json;charset=utf-8' },
                body: JSON.stringify({
                    conversationWith: getUsername(),
                    message: JSON.stringify({
                        journal: compressSessions(sessions),
                        sessionsToRemove: loadSessionsToRemove()
                    })
                })
            }).then(() => onPush());
        });
    }

    function addCustomHandles(handlesPanel) {
        const testRALogin = async (username, apiKey) => {
            if (username === '' || apiKey === '')
                return;

            raAPI = new RA_API(username, apiKey);
            openSpinner();
            const success = await raAPI.login();
            closeSpinner();

            showNotification(success ? 'Logged in successfully.' : 'Invalid username or API key.');
        };

        const saveButton = handlesPanel.querySelector('div.right');

        const raFieldset = document.createElement('fieldset');
        raFieldset.classList.add('spreadsheet');
        raFieldset.style.padding = '10px';
        handlesPanel.insertBefore(raFieldset, saveButton);

        const title = document.createElement('h4');
        title.innerHTML = 'RetroAchievements:&nbsp;';
        raFieldset.appendChild(title);

        const testLoginButton = document.createElement('button');
        testLoginButton.type = 'button';
        testLoginButton.classList.add('form_button', 'form_blue', 'secondary');
        testLoginButton.style.padding = '0';
        testLoginButton.innerText = 'Test credentials';
        title.appendChild(testLoginButton);

        const usernameInput = document.createElement('input');
        usernameInput.classList.add('form_text', 'back_form');
        usernameInput.placeholder = 'Username';
        usernameInput.type = 'text';
        usernameInput.name = 'profile_ra_username';
        usernameInput.value = options.retroAchievements?.username || '';
        raFieldset.appendChild(usernameInput);

        const apiKeyInput = document.createElement('input');
        apiKeyInput.classList.add('form_text', 'back_form');
        apiKeyInput.placeholder = 'API Key';
        apiKeyInput.type = 'password';
        apiKeyInput.name = 'profile_ra_apikey';
        apiKeyInput.value = options.retroAchievements?.apiKey || '';
        raFieldset.appendChild(apiKeyInput);

        const tipText = document.createElement('div');
        tipText.classList.add('text_grey');
        tipText.style.fontSize = '85%';
        tipText.innerHTML = 'Track your RA game progress. API Key can be obtained <a href="https://retroachievements.org/settings?tab=applications" target="_blank" class="text_pink">here</a>.';
        raFieldset.appendChild(tipText);

        testLoginButton.addEventListener('click', () => testRALogin(usernameInput.value, apiKeyInput.value));

        saveButton.addEventListener('click', async () => {
            options.retroAchievements = {
                username: usernameInput.value,
                apiKey: apiKeyInput.value
            };
            saveOptions();
            showNotification('HLTB+ options saved, reload to see the changes.', [
                { label: 'Reload', action: () => { location.reload(); } }
            ]);
        });
    }

    function createOptionsPanel(container) {
        if (!container) {
            console.error('createOptionsPanel(): No container provided');
            return;
        }

        const optionsPanel = document.createElement('div');
        optionsPanel.classList.add('in', 'back_primary', 'shadow_box');
        container.appendChild(optionsPanel);

        const title = document.createElement('h3');
        title.classList.add('head_padding', 'back_orange', 'center');
        title.innerText = 'HLTB+';
        optionsPanel.appendChild(title);

        const journalFieldset = document.createElement('fieldset');
        journalFieldset.classList.add('options-module__S5himG__fields', 'spreadsheet');
        optionsPanel.appendChild(journalFieldset);

        const journalFieldsetTitle = document.createElement('h4');
        journalFieldsetTitle.innerText = 'Journal:';
        journalFieldsetTitle.title = 'If enabled a new tab "Journal" will be added with detailed info about your game sessions';
        journalFieldset.appendChild(journalFieldsetTitle);

        const journalFieldsetCbContainer = document.createElement('div');
        journalFieldset.appendChild(journalFieldsetCbContainer);

        const journalEnabledCb = document.createElement('input');
        journalEnabledCb.id = ID_PREFIX + 'journal_enabled';
        journalEnabledCb.classList.add('form_checkbox');
        journalEnabledCb.type = 'checkbox';
        journalEnabledCb.checked = options.journalEnabled;
        journalFieldsetCbContainer.appendChild(journalEnabledCb);

        const journalEnabledLabel = document.createElement('label');
        journalEnabledLabel.setAttribute('for', ID_PREFIX + 'journal_enabled');
        journalEnabledLabel.innerText = 'Enabled';
        journalFieldsetCbContainer.appendChild(journalEnabledLabel);

        const saveButtonContainer = document.createElement('div');
        saveButtonContainer.classList.add('right');
        optionsPanel.appendChild(saveButtonContainer);

        const saveButton = document.createElement('input');
        saveButton.type = 'button';
        saveButton.classList.add('form_button', 'form_blue', 'primary');
        saveButton.value = 'Save';
        saveButton.addEventListener('click', () => {
            options.journalEnabled = journalEnabledCb.checked;
            saveOptions();
            showNotification('HLTB+ options saved, reload to see the changes.', [
                { label: 'Reload', action: () => { location.reload(); } }
            ]);
        });
        saveButtonContainer.appendChild(saveButton);
    }

    function addJournalTab(navigationElement) {
        const tabId = ID_PREFIX + 'journal_tab';
        if (navigationElement.querySelector('#' + tabId))
            return;

        const journalTab = document.createElement('li');
        journalTab.id = tabId;
        navigationElement.querySelector('ul').appendChild(journalTab);

        const link = document.createElement('a');
        link.innerText = 'Journal';
        link.href = '#';
        link.addEventListener('click', () => openJournalDialog());
        journalTab.appendChild(link);
    }

    function openJournalDialog() {
        if (journalDialogContainer)
            return;

        journalDialogContainer = document.createElement('div');
        journalDialogContainer.id = ID_PREFIX + 'journal_dialog_container';

        let style = 'position: fixed;';
        style += 'width: 100%; height: 100vh;';
        style += 'top: 0; left: 0;';
        style += 'background: rgba(0, 0, 0, 0.5);';
        style += 'display: flex; justify-content: center; align-items: center;';

        journalDialogContainer.style = style;
        journalDialogContainer.addEventListener('click', () => closeJournalDialog());
        document.body.appendChild(journalDialogContainer);

        const dialogContent = document.createElement('div');
        dialogContent.classList.add('content_100');
        dialogContent.addEventListener('click', event => {
            event.stopPropagation();
        });
        journalDialogContainer.appendChild(dialogContent);

        const dialog = document.createElement('div');
        dialog.classList.add('in', 'back_primary', 'shadow_box');
        dialog.style.maxHeight = '90vh';
        dialogContent.appendChild(dialog);

        const title = document.createElement('h3');
        title.classList.add('head_padding', 'back_orange', 'center');
        title.style = 'display: flex; justify-content: space-between;';
        dialog.appendChild(title);

        const titleText = document.createElement('span');
        titleText.innerText = 'Journal';
        titleText.style.flex = '1';
        title.appendChild(titleText);

        const closeBtn = document.createElement('button');
        closeBtn.innerText = 'X';
        closeBtn.addEventListener('click', () => closeJournalDialog());
        title.appendChild(closeBtn);

        addJournalContent(dialog);
    }

    function closeJournalDialog() {
        if (!journalDialogContainer)
            return;

        removejournalContent();
        journalDialogContainer.remove();
        journalDialogContainer = null;
    }

    function reloadJournalDialog() {
        closeJournalDialog();
        openJournalDialog();
    }

    function addJournalContent(container) {
        if (journalContainer)
            return;

        journalContainer = document.createElement('div');
        journalContainer.id = ID_PREFIX + 'journal_tab_content';
        journalContainer.classList.add('contain_out');
        container.appendChild(journalContainer);

        const innerContainer = document.createElement('div');
        innerContainer.classList.add('contain_in');
        innerContainer.style = 'overflow-y: auto; max-height: 80vh; max-width: none;';
        journalContainer.appendChild(innerContainer);

        const leftColumn = document.createElement('div');
        leftColumn.classList.add('content_25_extend', 'spaced');
        innerContainer.appendChild(leftColumn);

        const calendarPanel = document.createElement('div');
        calendarPanel.classList.add('in', 'back_secondary', 'shadow_box');
        calendarPanel.style.marginBottom = '12px';
        leftColumn.appendChild(calendarPanel);

        const summaryPanel = document.createElement('div');
        summaryPanel.classList.add('in', 'back_primary', 'shadow_box');
        leftColumn.appendChild(summaryPanel);

        const rightColumn = document.createElement('div');
        rightColumn.classList.add('content_75', 'spaced');
        innerContainer.appendChild(rightColumn);

        const journalPanel = document.createElement('div');
        journalPanel.classList.add('in', 'back_primary', 'shadow_box');
        rightColumn.appendChild(journalPanel);

        const clear = document.createElement('div');
        clear.classList.add('clear');
        innerContainer.appendChild(clear);

        const now = new Date();
        const journal = new Journal(
            journalPanel,
            now,
            () => { calendar.moveToPrevDate(); },
            () => { calendar.moveToNextDate(); }
        );
        const summary = new Summary(summaryPanel, now);
        const calendar = new Calendar(
            calendarPanel,
            now,
            newDate => {
                journal.setDate(newDate);
                summary.setDate(newDate);
            }
        );
    }

    function removejournalContent() {
        if (!journalContainer)
            return;

        journalContainer.remove();
        journalContainer = null;
    }

    function attachUserStatsEvents(userStatsForm) {
        const updateUserStats = (wait) => {
            clearSessionsStats();

            const category = statsPage.categorySelect.value;
            const yearMode = statsPage.yearSelect.selectedMode;
            const years = statsPage.yearSelect.selectedYears.map(year => Number.parseInt(year));
            const platformMode = statsPage.platformSelect.selectedMode;
            const platforms = statsPage.platformSelect.selectedPlatforms;
            const storefrontMode = statsPage.storefrontSelect.selectedMode;
            const storefronts = statsPage.storefrontSelect.selectedStorefronts;

            loadSessions().then(sessions => {
                let filteredSessions = filterSessionsByCategory(addExtraDataToSessions(sessions), category);
                filteredSessions = filterSessionsByYear(filteredSessions, category, yearMode, years);
                filteredSessions = filterSessionsByPlatform(filteredSessions, platformMode, platforms);
                filteredSessions = filterSessionsByStorefront(filteredSessions, storefrontMode, storefronts);
                addSessionsStats(filteredSessions, wait);

                const games = getPageProps()?.userStats.gameList;
                addTitleListStats(games, sessions, wait);
            });
        }

        const initializeSelectedOptions = (select, selectedKey, callback) => {
            const { wrapper } = select;

            setTimeout(() => {
                const modeInputs = wrapper.querySelectorAll(
                    'label[class*="_mode_option"] input'
                );

                if (modeInputs.length === 0 || wrapper.classList.contains('events_initialized'))
                    return;

                wrapper.classList.add('events_initialized');
                wrapper.addEventListener('change', event => {
                    const target = event.target;

                    // Selection mode changed.
                    if (target.matches('label[class*="_mode_option"] input')) {
                        const mode = target.parentElement.querySelector('span').innerText;
                        select.selectedMode = mode === 'Include' ? 'include' : 'exclude';
                        callback();
                        return;
                    }

                    const option = target.closest('label[class*="_option"]');
                    if (!option || !wrapper.contains(option))
                        return;

                    const input = option.querySelector('input');
                    const value = option.querySelector('span').innerText;
                    const selected = select[selectedKey];
                    const index = selected.indexOf(value);

                    if (input.checked && index === -1)
                        selected.push(value);
                    else if (!input.checked && index !== -1)
                        selected.splice(index, 1);

                    callback();
                });

                wrapper.addEventListener('click', event => {
                    const clearButton = event.target.closest(
                        'button[class*="_clear_button"]'
                    );

                    if (!clearButton || !wrapper.contains(clearButton)) return;

                    select[selectedKey] = [];
                    callback();
                });
            }, 100);
        };

        const getSelectedYears = (callback) => initializeSelectedOptions(
            statsPage.yearSelect,
            'selectedYears',
            callback
        );

        const getSelectedPlatforms = (callback) => initializeSelectedOptions(
            statsPage.platformSelect,
            'selectedPlatforms',
            callback
        );

        const getSelectedStorefronts = (callback) => initializeSelectedOptions(
            statsPage.storefrontSelect,
            'selectedStorefronts',
            callback
        );

        statsPage.categorySelect = userStatsForm.querySelector('select[name="showcat"]');
        statsPage.categorySelect.addEventListener('change', () => updateUserStats(true));

        const selectWrappers = userStatsForm.querySelectorAll('.multiselect_wrapper');
        statsPage.yearSelect = {
            wrapper: selectWrappers[0],
            button: selectWrappers[0].querySelector('.multiselect_trigger'),
            selectedMode: 'include',
            selectedYears: [],
        };
        statsPage.yearSelect.button.addEventListener('click', () => {
            getSelectedYears(() => updateUserStats(true));
        });
        statsPage.platformSelect = {
            wrapper: selectWrappers[1],
            button: selectWrappers[1].querySelector('.multiselect_trigger'),
            selectedMode: 'include',
            selectedPlatforms: []
        };
        statsPage.platformSelect.button.addEventListener('click', () => {
            getSelectedPlatforms(() => updateUserStats(true));
        });
        statsPage.storefrontSelect = {
            wrapper: selectWrappers[2],
            button: selectWrappers[2].querySelector('.multiselect_trigger'),
            selectedMode: 'include',
            selectedStorefronts: []
        };
        statsPage.storefrontSelect.button.addEventListener('click', () => {
            getSelectedStorefronts(() => updateUserStats(true));
        });

        updateUserStats(false);
    }

    function onStatsLoad(callback) {
        waitForElement('#user_stats .loading_bar', loadingBar => {
            waitForElement('#user_stats h1, #user_stats .global_padding.center', content => {
                if (content.tagName === 'H1')
                    callback(content.parentElement);
            });
        });
    }

    function createStatContainer(parent, width, title) {
        const wrapper = document.createElement('div');
        wrapper.classList.add('content_' + width);
        parent.appendChild(wrapper);

        if (title) {
            const header = document.createElement('h2');
            header.classList.add('head_padding', 'center');
            header.innerText = title;
            wrapper.appendChild(header);
        }

        const container = document.createElement('div');
        container.classList.add('in', 'back_primary', 'shadow_border');
        wrapper.appendChild(container);

        return container;
    }

    function createStatsRow() {
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.flexWrap = 'balance';
        row.style.justifyContent = 'space-around';
        return row;
    }

    function createSimpleStat(label, value, color) {
        const stat = document.createElement('div');
        stat.style.textAlign = 'center';
        stat.style.padding = '2% 0';

        const valueElement = document.createElement('h1');
        valueElement.classList.add('text_' + (color || 'pink'));
        valueElement.innerText = value;
        stat.appendChild(valueElement);

        const labelElement = document.createElement('h4');
        labelElement.innerText = label;
        stat.appendChild(labelElement);

        return stat;
    }

    function clearSessionsStats() {
        document.getElementById('sessions_stats')?.remove();
    }

    function addSessionsStats(sessions, wait) {
        const addStats = (userStats) => {
            const sessionsStatsContainer = document.createElement('div');
            sessionsStatsContainer.id = 'sessions_stats';
            sessionsStatsContainer.classList.add('content_100', 'back_form', 'shadow_box');
            sessionsStatsContainer.style.overflow = 'auto';
            sessionsStatsContainer.style.paddingBottom = '1%';
            userStats.parentElement.insertBefore(sessionsStatsContainer, userStats);

            const sessionsStatsTitle = document.createElement('h1');
            sessionsStatsTitle.classList.add('head_padding', 'center');
            sessionsStatsTitle.innerText = 'Sessions Summary';
            sessionsStatsContainer.appendChild(sessionsStatsTitle);

            addSessionsStatsSummary(sessionsStatsContainer, sessions);
            addSessionsStatsDetailed(sessionsStatsContainer, sessions);
        };

        if (wait)
            onStatsLoad(userStats => addStats(userStats));
        else
            addStats(document.getElementById('user_stats'));
    }

    function addSessionsStatsSummary(sessionsStatsContainer, sessions) {
        const wrapper = document.createElement('div');
        wrapper.classList.add('content_100');
        sessionsStatsContainer.appendChild(wrapper);

        const container = document.createElement('div');
        container.classList.add('in', 'back_primary', 'shadow_border', 'center');
        wrapper.appendChild(container);

        const summaryGrid = document.createElement('div');
        summaryGrid.style.display = 'grid';
        summaryGrid.style.gridTemplateColumns = 'repeat(3, 1fr)';
        container.appendChild(summaryGrid);

        let gameIds = [];
        let totalTime = 0;
        sessions.forEach(session => {
            if (gameIds.indexOf(session.game.link) < 0)
                gameIds.push(session.game.link);
            totalTime += session.duration;
        });

        let sessionsCount = sessions.length;
        let gamesCount = gameIds.length;
        const d = formatDuration(totalTime / 1000);
        let timeCount = d.h + 'h ' + d.m + 'm ' + d.s + 's';

        summaryGrid.appendChild(createSimpleStat('Sessions', sessionsCount));
        summaryGrid.appendChild(createSimpleStat('Games played', gamesCount));
        summaryGrid.appendChild(createSimpleStat('Total play time', timeCount));
    }

    function addSessionsStatsDetailed(sessionsStatsContainer, sessions) {
        const monthTime = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        const weekdayTime = [0, 0, 0, 0, 0, 0, 0];
        const platformTime = {};
        sessions.forEach(session => {
            monthTime[session.date.getMonth()] += session.duration;
            weekdayTime[session.date.getDay()] += session.duration;
            const platform = session.game.platform ? session.game.platform.replaceAll(' ', '_') : 'Unknown';

            if (!platformTime[platform])
                platformTime[platform] = 0;
            platformTime[platform] += session.duration;
        });

        // Sessions time split by month
        const monthTimeContainer = createStatContainer(sessionsStatsContainer, 100, 'Hours by Month');
        const monthTimeRow = createStatsRow();
        monthTimeContainer.appendChild(monthTimeRow);


        const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
        for (let i = 0; i < 12; i++) {
            const hours = Math.round(monthTime[i] / 3600000);
            monthTimeRow.appendChild(createSimpleStat(monthNames[i].substring(0, 3), hours, 'blue'));
        }

        // Sessions time split by weekday
        const weekdayTimeContainer = createStatContainer(sessionsStatsContainer, 50, 'Hours by Week Day');
        const weekdayTimeRow = createStatsRow();
        weekdayTimeContainer.appendChild(weekdayTimeRow);

        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        for (let i = 0; i < 7; i++) {
            const dayIndex = (i + 1) % 7;
            const hours = Math.round(weekdayTime[(i + 1) % 7] / 3600000);
            weekdayTimeRow.appendChild(createSimpleStat(dayNames[dayIndex].substring(0, 3), hours, 'orange'))
        }

        // Sessions time split by platform
        const platformTimeContainer = createStatContainer(sessionsStatsContainer, 50, 'Hours by Platform');
        const platformTimeRow = createStatsRow();
        platformTimeContainer.appendChild(platformTimeRow);

        const platformNames = Object.keys(platformTime);
        for (let i = 0; i < platformNames.length; i++) {
            const name = platformNames[i].replaceAll('_', ' ');
            const hours = Math.round(platformTime[platformNames[i]] / 3600000);
            platformTimeRow.appendChild(createSimpleStat(name, hours, 'purple'));
        }
    }

    function addTitleListStats(games, sessions, wait) {
        if (wait)
            onStatsLoad(userStats => addTitleListStatsColumns(userStats, games, sessions));
        else
            addTitleListStatsColumns(document.getElementById('user_stats'), games, sessions);
    }

    function addTitleListStatsColumns(userStats, games, sessions) {
        const paginationButtons = userStats.querySelectorAll('[class*="pagination_primary"] button');
        paginationButtons.forEach(button => button.addEventListener('click', () =>
            setTimeout(() => addTitleListStatsColumns(userStats, games, sessions), 100)));

        const titleList = userStats.querySelector('[class*="user_game_list"]');
        const header = titleList.querySelector('thead tr');
        let completionDateHeader = titleList.querySelector('.completion-date-header');
        if (!completionDateHeader) {
            completionDateHeader = document.createElement('th');
            completionDateHeader.classList.add('completion-date-header', 'global_padding', 'right');
            completionDateHeader.innerText = 'Completion date';
            header.appendChild(completionDateHeader);
        }
        let sessionsHeader = titleList.querySelector('.sessions-header');
        if (!sessionsHeader) {
            sessionsHeader = document.createElement('th');
            sessionsHeader.classList.add('sessions-header', 'global_padding', 'right');
            sessionsHeader.innerText = 'Sessions';
            header.appendChild(sessionsHeader);
        }

        const rows = titleList.querySelectorAll('tbody tr.spreadsheet');
        rows.forEach(row => {
            const href = row.querySelector('a').href.split('/');
            const gameId = Number.parseInt(href[href.length - 1]);
            const game = games.find(g => g.game_id === gameId);
            const gameSessions = sessions.filter(session => session.game.game_id === gameId);

            let completionDateColumn = row.querySelector('.completion-date');
            if (!completionDateColumn) {
                completionDateColumn = document.createElement('td');
                completionDateColumn.classList.add('completion-date', 'right');
                row.appendChild(completionDateColumn);
            }
            completionDateColumn.innerText = game.date_complete !== '0000-00-00' ? game.date_complete : '---';

            let sessionsColumn = row.querySelector('.sessions');
            if (!sessionsColumn) {
                sessionsColumn = document.createElement('td');
                sessionsColumn.classList.add('sessions', 'right');
                row.appendChild(sessionsColumn);
            }
            sessionsColumn.innerText = gameSessions.length === 0 ? '---' : gameSessions.length;
        });
    }

    function normalizeDate(date) {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }

    function getPageProps() {
        return JSON.parse(document.querySelector('script#__NEXT_DATA__').innerHTML).props.pageProps;
    }

    function addExtraDataToSessions(sessions) {
        const games = getPageProps()?.userStats?.gameList || [];
        return sessions.map(session => {
            const game = games.filter(game => game.id == session.game.link)[0];
            if (game) {
                session.game.date_added = game.date_added;
                session.game.date_complete = game.date_complete;
                session.game.game_id = game.game_id;
                session.game.platform = game.platform;
                session.game.play_storefront = game.play_storefront;
                session.game.release_year = game.release_year;
                session.game.review_score = game.review_score;
            }
            return session;
        });
    }

    function filterSessionsByDates(sessions, dateStart, dateEnd) {
        const nDateStart = normalizeDate(dateStart);
        const nDateEnd = normalizeDate(dateEnd ? dateEnd : dateStart);
        return sessions.filter(session => {
            const nDate = normalizeDate(session.date);
            return nDate >= nDateStart && nDate <= nDateEnd;
        });
    }

    /**
     * @param {Session []} sessions 
     * @param {'user_catalog' | 'user_beat' | 'game_date'} category 
     */
    function filterSessionsByCategory(sessions, category) {
        return category === 'user_catalog' ? sessions : sessions.filter(session => {
            return session.game.date_complete !== '0000-00-00';
        });
    }

    /**
     * @param {Session []} sessions 
     * @param {'user_catalog' | 'user_beat' | 'game_date'} category 
     * @param {'include' | 'exclude'} mode 
     * @param {Integer []} years 
     */
    function filterSessionsByYear(sessions, category, mode, years) {
        if (years.length === 0)
            return sessions;

        return sessions.filter(session => {
            const year = category === 'game_date' ? session.game.release_year : session.date.getFullYear();
            return mode === 'include' ? years.indexOf(year) >= 0 : years.indexOf(year) === -1;
        });
    }

    /**
     * @param {Session []} sessions 
     * @param {'include' | 'exclude'} mode 
     * @param {String []} platforms 
     */
    function filterSessionsByPlatform(sessions, mode, platforms) {
        if (platforms.length === 0)
            return sessions;

        return sessions.filter(session => {
            const platform = session.game.platform;
            return mode === 'include' ? platforms.indexOf(platform) >= 0 : platforms.indexOf(platform) === -1;
        });
    }

    /**
     * @param {Session []} sessions 
     * @param {'include' | 'exclude'} mode 
     * @param {String []} storefronts 
     */
    function filterSessionsByStorefront(sessions, mode, storefronts) {
        if (storefronts.length === 0)
            return sessions;

        return sessions.filter(session => {
            const storefront = session.game.play_storefront;
            return mode === 'include' ? storefronts.indexOf(storefront) >= 0 : storefronts.indexOf(storefront) === -1;
        });
    }

    function twoDigits(num) {
        return num >= 10
            ? num.toString()
            : '0' + num.toString();
    }

    function compareString(a, b) {
        const na = a.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^0-9a-z\s]/gi, '');
        const nb = b.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^0-9a-z\s]/gi, '');
        const naParts = na.split(' ');
        let matches = 0;
        for (let i = 0; i < naParts.length; i++) {
            if (nb.indexOf(naParts[i]) !== -1)
                matches++;
        }
        const matchPercent = (matches / naParts.length) * 100;
        console.log(a, b, matchPercent);
        return matchPercent;
    }

    class RA_API {
        API = 'https://retroachievements.org/API/';
        loggedIn = false;
        profile = null;

        constructor(username, apiKey) {
            this.username = username;
            this.apiKey = apiKey;
        }

        async login() {
            const url = new URL('API_GetUserProfile.php', this.API);
            url.searchParams.set('u', this.username);
            url.searchParams.set('y', this.apiKey);
            const response = await fetch(url);

            if (!response.ok) {
                this.loggedIn = false;
                return false;
            }

            this.profile = await response.json();
            this.loggedIn = true;
            return true;
        }

        async getGame(gameId) {
            const url = new URL('API_GetGame.php', this.API);
            url.searchParams.set('y', this.apiKey);
            url.searchParams.set('i', gameId);
            const response = await fetch(url);

            if (!response.ok)
                return null;

            return await response.json();
        }

        async getGameProgress(gameId) {
            const url = new URL('API_GetGameInfoAndUserProgress.php', this.API);
            url.searchParams.set('y', this.apiKey);
            url.searchParams.set('u', this.username);
            url.searchParams.set('g', gameId);
            url.searchParams.set('a', 1);
            const response = await fetch(url);

            if (!response.ok)
                return null;

            return await response.json();
        }

        getBadgeUrl(achievement, unlocked) {
            const badgeName = achievement.BadgeName + (unlocked ? '' : '_lock');
            return 'https://media.retroachievements.org/Badge/' + badgeName + '.png';
        }
    }

    class CounterTracker {
        constructor(gameLink, name, value, min, max, step) {
            this.id = new Date().getTime();
            this.gameLink = gameLink;
            this.name = name;
            this.value = value;
            this.min = min;
            this.max = max;
            this.step = step;
        }

        render(container) {
            const toolbar = document.createElement('div');
            toolbar.style.display = 'flex';
            toolbar.style.gap = '8px';
            toolbar.style.justifyContent = 'space-between';
            toolbar.style.marginBottom = '8px';
            container.appendChild(toolbar);

            const name = document.createElement('h4');
            name.style.flex = '1';
            name.innerText = this.name;
            toolbar.appendChild(name);

            const editBtn = document.createElement('img');
            editBtn.src = 'https://howlongtobeat.com/img/icon_edit.png';
            editBtn.title = 'Edit Counter';
            editBtn.style.height = '23px';
            editBtn.addEventListener('click', () => openEditCounterDialog(null, this));
            toolbar.appendChild(editBtn);

            const removeBtn = document.createElement('img');
            removeBtn.src = 'https://howlongtobeat.com/img/icon_delete.png';
            removeBtn.title = 'Delete Counter';
            removeBtn.style.height = '23px';
            removeBtn.addEventListener('click', () => {
                openModalDialog(
                    'DELETE_COUNTER_DIALOG',
                    'Are you sure you want to delete this Counter?',
                    null,
                    [
                        {
                            label: 'Ok', primary: true,
                            action: () => {
                                saveCounterTrackers(loadCounterTrackers().filter(c => c.id !== this.id));
                                location.reload();
                            }
                        },
                        { label: 'Cancel' }
                    ]);
            });
            toolbar.appendChild(removeBtn);

            const counter = document.createElement('div');
            counter.style = 'display: flex; flex-direction: row; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 8px;';
            container.appendChild(counter);

            const valueSpan = document.createElement('span');
            this.updateValue(valueSpan);

            const decBtn = document.createElement('button');
            decBtn.type = 'button';
            decBtn.classList.add('form_button', 'back_orange');
            decBtn.innerHTML = '<i class="fa-solid fa-minus"></i>';
            decBtn.addEventListener('click', () => this.decreaseValue(valueSpan));
            counter.appendChild(decBtn);

            counter.appendChild(valueSpan);

            const incBtn = document.createElement('button');
            incBtn.type = 'button';
            incBtn.classList.add('form_button', 'back_green');
            incBtn.innerHTML = '<i class="fa-solid fa-plus"></i>';
            incBtn.addEventListener('click', () => this.increaseValue(valueSpan));
            counter.appendChild(incBtn);
        }

        updateValue(element) {
            element.innerText = this.value + (this.max ? (' of ' + this.max) : '');
        }

        decreaseValue(element) {
            this.value = Number.parseInt(this.value) - Number.parseInt(this.step);
            if (Number.parseInt(this.value) < Number.parseInt(this.min))
                this.value = Number.parseInt(this.min);
            this.updateValue(element);

            saveCounterTracker(this);
        }

        increaseValue(element) {
            this.value = Number.parseInt(this.value) + Number.parseInt(this.step);
            if (Number.parseInt(this.value) > Number.parseInt(this.max))
                this.value = Number.parseInt(this.max);
            this.updateValue(element);

            saveCounterTracker(this);
        }
    }

    class ChecklistTracker {
        constructor(gameLink, name, items) {
            this.id = new Date().getTime();
            this.gameLink = gameLink;
            this.name = name;
            this.items = items;
        }

        render(container) {
            const toolbar = document.createElement('div');
            toolbar.style.display = 'flex';
            toolbar.style.gap = '8px';
            toolbar.style.justifyContent = 'space-between';
            toolbar.style.marginBottom = '8px';
            container.appendChild(toolbar);

            const name = document.createElement('h4');
            name.style.flex = '1';
            name.innerText = this.name;
            toolbar.appendChild(name);

            const progressBtn = document.createElement('img');
            progressBtn.classList.add('FnTDZq_option_detail');
            progressBtn.src = 'https://howlongtobeat.com/img/icon_expand.png';
            progressBtn.title = 'View Checklist';
            progressBtn.style.height = '23px';
            progressBtn.addEventListener('click', () => openChecklistTrackerDialog(this));
            toolbar.appendChild(progressBtn);

            const editBtn = document.createElement('img');
            editBtn.src = 'https://howlongtobeat.com/img/icon_edit.png';
            editBtn.title = 'Edit Checklist';
            editBtn.style.height = '23px';
            editBtn.addEventListener('click', () => openEditChecklistDialog(null, this));
            toolbar.appendChild(editBtn);

            const removeBtn = document.createElement('img');
            removeBtn.src = 'https://howlongtobeat.com/img/icon_delete.png';
            removeBtn.title = 'Delete Checkist';
            removeBtn.style.height = '23px';
            removeBtn.addEventListener('click', () => {
                openModalDialog(
                    'DELETE_CHECKLIST_DIALOG',
                    'Are you sure you want to delete this Checklist?',
                    null,
                    [
                        {
                            label: 'Ok', primary: true,
                            action: () => {
                                saveChecklistTrackers(loadChecklistTrackers().filter(c => c.id !== this.id));
                                location.reload();
                            }
                        },
                        { label: 'Cancel' }
                    ]);
            });
            toolbar.appendChild(removeBtn);

            let checked = 0;
            this.items.forEach(i => checked += i.checked ? 1 : 0);

            const progress = document.createElement('span');
            progress.innerText = checked + ' of ' + this.items.length;
            container.appendChild(createWrapperDataRow('Progress', progress));

            const margin = document.createElement('div');
            margin.style.marginBottom = '12px';
            container.appendChild(margin);
        }
    }

    class ChecklistItem {
        constructor(checked, icon, label, description, isSubitem) {
            this._checkDate = null;
            this._checked = checked;
            this.icon = icon;
            this.label = label;
            this.description = description;
            this.isSubitem = isSubitem;
            this.eventListener = undefined;
        }

        get checkDate() {
            return this._checkDate;
        }

        get checked() {
            return this._checked;
        }

        set checked(checked) {
            this._checked = checked;
            this._checkDate = checked ? new Date() : null;
            this.triggerEvent('change');
        }

        triggerEvent(event) {
            if (this.eventListener)
                this.eventListener(this, event);
        }

        render() {
            const row = document.createElement('div');
            row.style = 'display: flex; flex-direction: row; gap: 4px; align-items: center;';
            row.classList.add('in', 'spreadsheet');
            if (this.isSubitem)
                row.style.marginLeft = '20px';

            const cbId = crypto.randomUUID();

            const cbInput = document.createElement('input');
            cbInput.id = cbId;
            cbInput.classList.add('form_checkbox');
            cbInput.type = 'checkbox';
            cbInput.checked = this.checked;
            cbInput.addEventListener('change', () => this.checked = cbInput.checked);
            row.appendChild(cbInput);

            if (this.icon) {
                const iconWrapper = document.createElement('div');
                iconWrapper.style = 'display: flex; flex-direction: row; justify-content: center; align-items:center; width: 64px; max-height: 64px; overflow: hidden;';
                row.appendChild(iconWrapper);

                const icon = document.createElement('img');
                icon.src = this.icon;
                icon.style.maxWidth = '64px';
                iconWrapper.appendChild(icon);
            }

            const textWrapper = document.createElement('div');
            textWrapper.style = 'flex: 1; display: flex; flex-direction: column;';
            row.appendChild(textWrapper);

            const label = document.createElement('label');
            label.setAttribute('for', cbId);
            label.innerHTML = '<strong>' + this.label + '</strong>';
            textWrapper.appendChild(label);

            if (this.description) {
                const description = document.createElement('span');
                description.innerText = this.description;
                textWrapper.appendChild(description);
            }

            const menuBtn = document.createElement('button');
            menuBtn.type = 'button';
            menuBtn.innerHTML = '<i class="fa-solid fa-fw fa-ellipsis-vertical"></i>';
            menuBtn.style = 'background: none; border: none; position: relative;';
            row.appendChild(menuBtn);

            const menu = document.createElement('div');
            menu.classList.add('in', 'back_secondary', 'shadow_box');
            menu.style = 'display: none; flex-direction: row; gap: 8px; position: absolute; top: 20px; right: 0; z-index: 1; padding: 20px;';
            menuBtn.appendChild(menu);

            const toggleMenu = () => { menu.style.display = menu.style.display === 'none' ? 'flex' : 'none'; };
            menuBtn.addEventListener('click', () => toggleMenu());

            const editBtn = document.createElement('i');
            editBtn.classList.add('fa-solid', 'fa-pencil', 'fa-fw', 'fa-lg');
            editBtn.title = 'Edit item';
            editBtn.addEventListener('click', () => this.triggerEvent('edit'));
            menu.appendChild(editBtn);

            const delBtn = document.createElement('i');
            delBtn.classList.add('fa-solid', 'fa-trash', 'fa-fw', 'fa-lg');
            delBtn.title = 'Remove item';
            delBtn.addEventListener('click', () => this.triggerEvent('delete'));
            menu.appendChild(delBtn);

            const mvUpBtn = document.createElement('i');
            mvUpBtn.classList.add('fa-solid', 'fa-arrows-up-to-line', 'fa-fw', 'fa-lg');
            mvUpBtn.title = 'Move item up';
            mvUpBtn.addEventListener('click', () => this.triggerEvent('move_up'));
            menu.appendChild(mvUpBtn);

            const mvDownBtn = document.createElement('i');
            mvDownBtn.classList.add('fa-solid', 'fa-arrows-down-to-line', 'fa-fw', 'fa-lg');
            mvDownBtn.title = 'Move item down';
            mvDownBtn.addEventListener('click', () => this.triggerEvent('move_down'));
            menu.appendChild(mvDownBtn);

            return row;
        }
    }

    class Game {
        constructor(title, link, image) {
            this.title = title;
            this.link = link;
            this.image = image;
            this.links = { ra: null };
        }
    }

    class Session {
        constructor(game, date, duration, lists, score) {
            this.game = game;
            this.date = date;
            this.duration = duration;
            this.lists = lists;
            this.score = score;
        }
    }

    class Calendar {
        constructor(container, date, onDateChange) {
            this.container = container;
            this.date = date;
            this.onDateChange = onDateChange;
            this.datePicker = null;
            this.render();
        }

        render() {
            this.renderTitle();
            this.renderActions();
            this.renderDatePicker();
        }

        renderTitle() {
            const title = document.createElement('h3');
            title.classList.add('head_padding', 'back_primary', 'center');
            title.innerText = 'Calendar';
            this.container.appendChild(title);
        }

        renderActions() {
            const actions = document.createElement('div');
            actions.style.display = 'flex';
            actions.style.columnGap = '8px';
            actions.style.flexWrap = 'wrap';
            this.container.appendChild(actions);

            actions.appendChild(this.createAction(
                'back_green',
                'Export',
                'Export Journal data to a file',
                exportJournal
            ));

            const openImportActions = () => {
                const importActions = document.getElementById(ID_PREFIX + 'import_actions');
                importActions.style.display = 'flex';
            };

            const closeImportActions = () => {
                const importActions = document.getElementById(ID_PREFIX + 'import_actions');
                importActions.style.display = 'none';
            };

            const importBtn = this.createAction(
                'back_blue',
                'Import',
                'Import Journal data from a file',
                () => openImportActions()
            );
            importBtn.addEventListener('blur', () => { setTimeout(() => closeImportActions(), 500); });
            importBtn.style.position = 'relative';
            actions.appendChild(importBtn);

            const importActions = document.createElement('div');
            importActions.id = ID_PREFIX + 'import_actions';
            importActions.classList.add('back_primary', 'shadow_box');
            importActions.style.position = 'absolute';
            importActions.style.zIndex = 1;
            importActions.style.left = 0;
            importActions.style.padding = '4px';
            importActions.style.top = '32px';
            importActions.style.display = 'none';
            importActions.style.flexDirection = 'column';
            importBtn.appendChild(importActions);

            importActions.appendChild(this.createAction(
                'back_blue',
                'Overwrite',
                'The existing Journal data will be replaced by the imported entries',
                () => importJournal('overwrite')
            ));

            importActions.appendChild(this.createAction(
                'back_blue',
                'Merge',
                'The existing Journal data will be merged with the new imported entries',
                () => importJournal('merge')
            ));

            actions.appendChild(this.createAction(
                'back_purple',
                'Sync',
                'Synchronize the Journal data in this browser with other browsers to have an unified log',
                syncJournal
            ));
        }

        renderDatePicker() {
            const fieldset = document.createElement('fieldset');
            fieldset.classList.add('options-module__S5himG__radios', 'spreadsheet');
            this.container.appendChild(fieldset);

            const title = document.createElement('h4');
            title.innerText = 'Date:';
            fieldset.appendChild(title);

            this.datePicker = document.createElement('input');
            this.datePicker.classList.add('form_text', 'back_form');
            this.datePicker.type = 'date';
            this.datePicker.addEventListener('change', event => {
                this.date = new Date(this.datePicker.value);
                this.onDateChange(this.date);
            });
            this.updateDatepickerDate();
            fieldset.appendChild(this.datePicker);
        }

        createAction(colorClass, label, title, onClick) {
            const button = document.createElement('button');
            button.type = 'button';
            button.classList.add('form_button', colorClass);
            button.innerText = label;
            button.title = title;
            button.style.flex = '1';
            button.addEventListener('click', () => onClick());
            return button;
        }

        updateDatepickerDate(date) {
            this.datePicker.value = this.date.toISOString().split('T')[0];
            this.datePicker.dispatchEvent(new Event('change'));
        }

        moveToPrevDate() {
            this.date.setDate(this.date.getDate() - 1);
            this.updateDatepickerDate();
        }

        moveToNextDate() {
            this.date.setDate(this.date.getDate() + 1);
            this.updateDatepickerDate();
        }
    }

    class Journal {
        constructor(container, date, onPrevDateCb, onNextDateCb) {
            this.container = container;
            this.date = date;
            this.onPrevDateCb = onPrevDateCb;
            this.onNextDateCb = onNextDateCb;
            this.render();
        }

        setDate(date) {
            this.date = date;
            this.updateTitleText();
            this.renderEntries();
        }

        async deleteJournalEntry(session) {
            if (confirm('Are you sure you want to delete this journal entry?')) {
                await removeSession(session);
                this.renderEntries();
            }
        }

        render() {
            this.renderTitle();
            this.renderEntries();
        }

        renderTitle() {
            const title = document.createElement('h3');
            title.classList.add('head_padding', 'back_orange', 'center');
            title.style.display = 'flex';
            title.style.justifyContent = 'space-between';
            this.container.appendChild(title);

            const prevButton = document.createElement('button');
            prevButton.innerHTML = '&lt;';
            prevButton.addEventListener('click', this.onPrevDateCb);
            title.appendChild(prevButton);

            const titleText = document.createElement('span');
            titleText.id = ID_PREFIX + 'journal_title_text';
            title.appendChild(titleText);
            this.updateTitleText();

            const nextButton = document.createElement('button');
            nextButton.innerHTML = '&gt;';
            nextButton.addEventListener('click', this.onNextDateCb);
            title.appendChild(nextButton);
        }

        renderEntries() {
            loadSessions().then(sessions => {
                const entries = this.container.querySelectorAll('.' + ID_PREFIX + 'journal_entry');
                entries.forEach(entry => entry.remove());
                this.container.querySelector('h4')?.remove();

                let filteredSessions = filterSessionsByDates(sessions, this.date);
                filteredSessions.forEach(session => {
                    this.renderJournalEntry(session);
                });
                if (filteredSessions.length === 0)
                    this.renderNoDataMessage();
            });
        }

        renderNoDataMessage() {
            const message = document.createElement('h4');
            message.classList.add('center');
            message.innerText = '-- No Data --';
            this.container.appendChild(message);
        }

        renderJournalEntry(session) {
            const entry = document.createElement('div');
            entry.classList.add(ID_PREFIX + 'journal_entry');
            this.container.appendChild(entry);

            const innerContainer = document.createElement('div');
            innerContainer.classList.add('in', 'spreadsheet');
            innerContainer.style.display = 'flex';
            innerContainer.style.flexDirection = 'row';
            innerContainer.style.justifyContent = 'space-between';
            innerContainer.style.alignItems = 'center';
            innerContainer.style.gap = '8px';
            entry.appendChild(innerContainer);

            const data = document.createElement('div');
            innerContainer.appendChild(data);

            const title = document.createElement('h4');
            title.style.display = 'flex';
            title.style.flexDirection = 'row';
            title.style.gap = '8px';
            data.appendChild(title);

            const titleLink = document.createElement('a');
            titleLink.href = '/submit/edit/' + session.game.link;
            titleLink.innerText = session.game.title;
            title.appendChild(titleLink);

            this.renderEntryActions(session, title);

            if (session.duration > 0) {
                const duration = document.createElement('strong');
                const d = formatDuration(session.duration / 1000);
                duration.innerText = d.h + 'h ' + d.m + 'm ' + d.s + 's';
                data.appendChild(duration);

                const timeFromTo = document.createElement('div');
                timeFromTo.classList.add('text_grey');
                timeFromTo.innerText = this.formatTimeFromTo(session);
                data.appendChild(timeFromTo);
            }

            if (session.score) {
                const scoreFromTo = document.createElement('div');
                scoreFromTo.classList.add('text_grey');
                scoreFromTo.innerText = this.formatScoreFromTo(session);
                data.appendChild(scoreFromTo);
            }

            if (session.lists) {

                if (session.duration <= 0) {
                    const time = document.createElement('div');
                    time.classList.add('text_grey');
                    time.innerText = 'At ' + twoDigits(session.date.getHours()) + ':' + twoDigits(session.date.getMinutes())
                    data.appendChild(time);
                }

                const listDetails = {
                    'p': { name: 'Playing', color: 'back_green' },
                    'b': { name: 'Backlog', color: 'back_blue' },
                    'r': { name: 'Replays', color: 'back_blueish' },
                    'cp': { name: 'Completed', color: 'back_purple' },
                    'rt': { name: 'Retired', color: 'back_red' },
                };

                const listsFromTo = document.createElement('div');
                listsFromTo.style.display = 'flex';
                listsFromTo.style.alignItems = 'center';
                listsFromTo.style.gap = '8px';
                listsFromTo.style.paddingTop = '4px';
                listsFromTo.style.flexWrap = 'wrap';
                session.lists.from.forEach(list => {
                    const listItem = document.createElement('b');
                    listItem.classList.add(listDetails[list]?.color || 'back_teal');
                    listItem.style.padding = '2px 4px';
                    listItem.style.borderRadius = '3px';
                    listItem.innerText = listDetails[list]?.name || list;
                    listsFromTo.appendChild(listItem);
                });
                const arrow = document.createElement('b');
                arrow.innerText = '>>';
                listsFromTo.appendChild(arrow);
                session.lists.to.forEach(list => {
                    const listItem = document.createElement('b');
                    listItem.classList.add(listDetails[list]?.color || 'back_teal');
                    listItem.style.padding = '2px';
                    listItem.style.borderRadius = '3px';
                    listItem.innerText = listDetails[list]?.name || list;
                    listsFromTo.appendChild(listItem);
                });
                data.appendChild(listsFromTo);
            }

            const image = document.createElement('img');
            image.width = 66;
            image.style.height = '100%';
            image.src = '/games/' + session.game.image;
            image.style.borderRadius = '3px';
            innerContainer.appendChild(image);
        }

        renderEntryActions(session, container) {
            const deleteAction = document.createElement('img');
            deleteAction.src = '/img/icon_delete.png';
            deleteAction.width = '23';
            deleteAction.height = '23';
            deleteAction.title = 'Delete entry';
            deleteAction.style.cursor = 'pointer';
            deleteAction.addEventListener('click', () => { this.deleteJournalEntry(session); });
            container.appendChild(deleteAction);
        }

        updateTitleText() {
            const titleText = document.querySelector('#' + ID_PREFIX + 'journal_title_text');
            titleText.innerText = formatDate(this.date) + ' Sessions';
        }

        formatTimeFromTo(session) {
            const start = twoDigits(session.date.getHours()) + ':' + twoDigits(session.date.getMinutes());
            const endTime = new Date(session.date.getTime() + session.duration);
            const end = twoDigits(endTime.getHours()) + ':' + twoDigits(endTime.getMinutes());
            return 'From ' + start + ' to ' + end;
        }

        formatScoreFromTo(session) {
            const from = (session.score.from / 10).toFixed(1);
            const to = (session.score.to / 10).toFixed(1)
            if (from === 0)
                return 'Score: ' + to;
            else
                return 'Score: ' + from + ' >> ' + to;
        }
    }

    class Summary {
        constructor(container, date) {
            this.container = container;
            this.date = date;
            this.dateStart = null;
            this.dateEnd = null;
            this.range = 'day';
            this.rangeSelector = null;
            this.rangeDayBtn = null;
            this.rangeWeekBtn = null;
            this.rangeMonthBtn = null;
            this.rangeYearBtn = null;
            this.fromToDates = null;
            this.gamesCount = null;
            this.sessionsCount = null;
            this.timeSummary = null;
            this.ranking = null;
            this.render();
            this.setRange(this.range);
        }

        setDate(date) {
            this.date = date;
            this.updateSummary();
        }

        calculateRangeDates() {
            switch (this.range) {
                case 'day':
                    this.dateStart = new Date(this.date.getFullYear(), this.date.getMonth(), this.date.getDate());
                    this.dateEnd = this.dateStart;
                    break;
                case 'week':
                    this.dateStart = new Date(this.date.getFullYear(), this.date.getMonth(), this.date.getDate());
                    let day = this.dateStart.getDay() || 7;
                    if (day !== 1)
                        this.dateStart.setHours(-24 * (day - 1));
                    this.dateEnd = new Date(this.dateStart.getFullYear(), this.dateStart.getMonth(), this.dateStart.getDate() + 6);
                    break;
                case 'month':
                    this.dateStart = new Date(this.date.getFullYear(), this.date.getMonth(), 1);
                    this.dateEnd = new Date(this.date.getFullYear(), this.date.getMonth(), new Date(this.date.getFullYear(), this.date.getMonth() + 1, 0).getDate());
                    break;
                case 'year':
                    this.dateStart = new Date(this.date.getFullYear(), 0, 1);
                    this.dateEnd = new Date(this.date.getFullYear(), 11, 31);
                    break;
            }
        }

        setRange(range) {
            this.range = range;

            [this.rangeDayBtn, this.rangeWeekBtn, this.rangeMonthBtn, this.rangeYearBtn].forEach(btn => {
                if (btn.classList.contains(this.range)) {
                    btn.classList.remove('back_secondary');
                    btn.classList.add('back_green');
                } else {
                    btn.classList.remove('back_green');
                    btn.classList.add('back_secondary');
                }
            });

            this.updateSummary();
        }

        render() {
            this.renderTitle();
            this.renderRangeSelector();
            this.renderFromToDates();
            this.renderSummary();
            this.renderRanking();
        }

        renderTitle() {
            const title = document.createElement('h3');
            title.classList.add('head_padding', 'back_orange', 'center');
            title.innerText = 'Summary';
            this.container.appendChild(title);
        }

        renderRangeSelector() {
            this.rangeSelector = document.createElement('div');
            this.rangeSelector.style.display = 'flex';
            this.rangeSelector.style.columnGap = '8px';
            this.rangeSelector.style.flexWrap = 'wrap';
            this.container.appendChild(this.rangeSelector);

            this.rangeDayBtn = this.addRangeButton('Day', 'day');
            this.rangeWeekBtn = this.addRangeButton('Week', 'week');
            this.rangeMonthBtn = this.addRangeButton('Month', 'month');
            this.rangeYearBtn = this.addRangeButton('Year', 'year');
        }

        renderFromToDates() {
            this.fromToDates = document.createElement('h4');
            this.fromToDates.style.padding = '4px 10px';
            this.fromToDates.innerHTML = 'From <span class="from text_grey"></span> to <span class="to text_grey"></span>';
            this.container.appendChild(this.fromToDates);
        }

        renderSummary() {
            this.gamesCount = this.addField('Unique games played');
            this.sessionsCount = this.addField('Play sessions');
            this.timeSummary = this.addField('Time played');
        }

        renderRanking() {
            const title = document.createElement('h4');
            title.id = ID_PREFIX + 'ranking_title';
            title.style.padding = '4px 0';
            title.innerText = 'Most played games';
            this.container.appendChild(title);

            this.ranking = document.createElement('div');
            this.ranking.style.display = 'flex';
            this.ranking.style.justifyContent = 'space-around';
            this.container.appendChild(this.ranking);
        }

        addRangeButton(label, range) {
            const button = document.createElement('button');
            button.style.flex = '1';
            button.classList.add(range, 'form_button', 'back_secondary');
            button.innerText = label;
            button.addEventListener('click', () => this.setRange(range));
            this.rangeSelector.appendChild(button);
            return button;
        }

        addField(label) {
            const field = document.createElement('h4');
            field.style.padding = '4px 10px';
            field.style.display = 'flex';
            field.style.justifyContent = 'space-between';
            field.innerHTML = label + ': <span class="text_grey"></span>';
            this.container.appendChild(field);
            return field;
        }

        updateFromToDates() {
            if (this.range === 'day') {
                this.fromToDates.style.display = 'none';
                return;
            }
            this.fromToDates.style.display = 'block';

            this.fromToDates.querySelector('.from').innerText = formatDate(this.dateStart);
            this.fromToDates.querySelector('.to').innerText = formatDate(this.dateEnd);
        }

        updateSummary() {
            loadSessions().then(sessions => {
                this.calculateRangeDates();
                this.updateFromToDates();

                const filteredSessions = filterSessionsByDates(sessions, this.dateStart, this.dateEnd);
                let gameIds = [];
                let totalTime = 0;

                filteredSessions.forEach(session => {
                    if (gameIds.indexOf(session.game.link) < 0)
                        gameIds.push(session.game.link);
                    totalTime += session.duration;
                });

                this.gamesCount.querySelector('span').innerText = gameIds.length;
                this.sessionsCount.querySelector('span').innerText = filteredSessions.length;
                const d = formatDuration(totalTime / 1000);
                this.timeSummary.querySelector('span').innerText = d.h + 'h ' + d.m + 'm ' + d.s + 's';

                this.updateRanking(filteredSessions);
            });
        }

        sessionsHasDuration(sessions) {
            for (let i = 0; i < sessions.length; i++) {
                if (sessions[i].duration > 0)
                    return true;
            }
            return false;
        }

        updateRanking(filteredSessions) {
            const rankingTitle = document.getElementById(ID_PREFIX + 'ranking_title');
            this.ranking.innerHTML = '';

            if (!this.sessionsHasDuration(filteredSessions)) {
                rankingTitle.style.display = 'none';
                return;
            }
            rankingTitle.style.display = 'block';

            const gamesRank = [];

            filteredSessions.forEach(session => {
                let gameRank = gamesRank.filter(g => g.game.link === session.game.link)[0];
                if (!gameRank)
                    gamesRank.push({ game: session.game, time: session.duration });
                else
                    gameRank.time += session.duration;
            });

            gamesRank.sort((a, b) => b.time - a.time);

            const rankingSize = 3;
            for (let i = 0; i < gamesRank.length && i < rankingSize; i++) {
                const gameRank = gamesRank[i];
                if (gameRank.time === 0)
                    return;

                const rank = document.createElement('a');
                rank.style.display = 'flex';
                rank.style.flexDirection = 'column';
                rank.style.alignItems = 'center';
                rank.href = '/submit/edit/' + gameRank.game.link;
                rank.title = gameRank.game.title;
                this.ranking.appendChild(rank);

                const image = document.createElement('img');
                image.width = 66;
                image.src = '/games/' + gameRank.game.image;
                image.style.borderRadius = '3px';
                rank.appendChild(image);

                const time = document.createElement('span');
                const t = formatDuration(gameRank.time / 1000);
                time.innerText = t.h + 'h ' + t.m + 'm ' + t.s + 's';
                rank.appendChild(time);
            }
        }
    }
})();
