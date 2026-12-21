import { push_thread_row } from '../../store.js';

export const data = {
    name: 'threadDelete',
    once: false,
    async execute(thread) {
		console.log('threadDelete', thread.id);

        const row = {
			event: 'threadDelete',
            channelId : thread.id,
        };

        push_thread_row(thread.id, row);
    }
};
