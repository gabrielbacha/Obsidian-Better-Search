// Explains the focused-folder toggle, which works together with Folder Toolkit,
// and says what to do when Folder Toolkit is missing, off or too old.
import { type App, Modal, Setting } from 'obsidian';
import { FOLDER_TOOLKIT_INSTALL_URL, folderToolkitStatus } from '../folder-toolkit';

export class FolderToolkitInfoModal extends Modal {
	constructor(app: App) {
		super(app);
	}

	onOpen(): void {
		const { contentEl } = this;
		contentEl.empty();
		this.modalEl.addClass('bsearch-ft-modal');
		this.setTitle('Search the focused folder');
		contentEl.createEl('p', {
			text: 'This button limits the search to the folder you focused in the file explorer with Folder Toolkit, a companion plugin by the same author. Focus a folder there (right-click it, then Focus this folder), turn this button on, and Better Search only looks inside that folder until you exit the focus.',
		});

		const status = folderToolkitStatus(this.app);
		const line = contentEl.createEl('p', { cls: 'bsearch-ft-status' });
		const install = (label: string) => new Setting(contentEl).addButton(b => b
			.setButtonText(label)
			.setCta()
			.onClick(() => {
				window.open(FOLDER_TOOLKIT_INSTALL_URL);
				this.close();
			}));
		switch (status.state) {
			case 'missing':
				line.setText('Folder Toolkit is not installed. It is recommended with Better Search: besides focusing a folder, it colors, groups and hides folders in the file explorer.');
				install('Install Folder Toolkit');
				break;
			case 'disabled':
				line.setText('Folder Toolkit is installed but turned off. Turn it on in Settings › Community plugins.');
				break;
			case 'outdated':
				line.setText('This version of Folder Toolkit cannot share its focused folder yet. Update it in Settings › Community plugins.');
				install('Open Folder Toolkit');
				break;
			case 'ready':
				line.setText(status.focused
					? `Folder in focus: ${status.focused}`
					: 'Folder Toolkit is on, but no folder is focused, so the search covers the whole vault.');
				break;
		}
	}

	onClose(): void {
		this.contentEl.empty();
	}
}
