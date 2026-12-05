/* Inline discussion threads for the course feed. Each post owns its draft and state. */
(() => {
    const paths = {
        up: '<path d="m6 15 6-6 6 6"/>',
        down: '<path d="m6 9 6 6 6-6"/>',
        image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
        like: '<path d="M7 10v11H3V10zM7 10l5-8a3 3 0 0 1 2 3l-1 5h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/>',
        message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
        close: '<path d="m6 6 12 12M18 6 6 18"/>'
    };
    const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
    const baseColumns = 'id, post_id, content, author_id, author_name, author_email, created_at';
    const missingSchema = error => ['42703', '42P01', 'PGRST204', 'PGRST205'].includes(error?.code);
    // Supabase also returns UTC timestamps from the legacy column without a zone suffix.
    const commentDate = timestamp => new Date(typeof timestamp === 'string' &&
        /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(timestamp)
        ? timestamp.replace(' ', 'T') + 'Z' : timestamp);

    Object.assign(CourseInterface.prototype, {
        async togglePostComments(postData, card) {
            if (!card) return;
            let section = card.querySelector('.post-comments');
            if (!section) {
                section = this.createPostComments(postData, card);
                card.append(section);
            } else {
                section.hidden = !section.hidden;
            }
            const expanded = !section.hidden;
            card.querySelector('.comment-btn')?.setAttribute('aria-expanded', String(expanded));
            if (expanded && !section.thread.loaded && !section.thread.loading) {
                await this.loadCommentsForPost(postData.id, section);
            }
            if (expanded) section.querySelector('textarea').focus({ preventScroll: true });
        },

        createPostComments(postData, card) {
            const section = document.createElement('section');
            section.className = 'post-comments';
            section.id = `post-comments-${postData.id}`;
            section.setAttribute('aria-label', 'Post comments');
            section.thread = {
                postData, card, comments: [], profiles: new Map(this.feedProfileMap || []),
                likes: new Map(), liked: new Set(), pendingLikes: new Set(), expandedReplies: new Set(),
                features: null, likesAvailable: false, loaded: false, loading: false, submitting: false, deleting: null,
                replyTo: null, image: null, imagePreview: null
            };
            section.innerHTML = `
                <div class="feed-comments-toolbar">
                    <button type="button" class="feed-comments-toggle">${icon('up')} Hide comments</button>
                </div>
                <form class="feed-comment-composer">
                    <img class="feed-comment-avatar feed-composer-avatar" alt="Your avatar" />
                    <div class="feed-comment-fields">
                        <div class="feed-reply-context" hidden><span></span><button type="button" aria-label="Cancel reply">${icon('close')}</button></div>
                        <div class="feed-comment-input-wrap">
                            <textarea rows="1" maxlength="500" placeholder="Write a thoughtful comment..." aria-label="Write a comment"></textarea>
                            <label class="feed-comment-image-picker" title="Attach an image" hidden>
                                ${icon('image')}<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Attach an image" />
                            </label>
                        </div>
                        <div class="feed-comment-image-preview" hidden><img alt="Selected attachment" /><button type="button" aria-label="Remove image">${icon('close')}</button></div>
                    </div>
                    <button type="submit" class="feed-comment-submit" disabled>Comment</button>
                </form>
                <p class="feed-comment-status" role="status" aria-live="polite"></p>
                <div class="feed-comments-list" aria-label="Comments"></div>`;
            const button = card.querySelector('.comment-btn');
            button?.setAttribute('aria-controls', section.id);
            button?.setAttribute('aria-label', 'Show comments');
            section.querySelector('.feed-comments-toggle').onclick = () => {
                section.hidden = true;
                button?.setAttribute('aria-expanded', 'false');
                button?.focus({ preventScroll: true });
            };
            const avatar = section.querySelector('.feed-composer-avatar');
            const currentProfile = section.thread.profiles.get(this.currentUser?.id);
            avatar.src = currentProfile?.avatar_url || document.getElementById('createPostAvatar')?.src ||
                this.currentUser?.user_metadata?.avatar_url || 'Images/favicon.png';
            const input = section.querySelector('textarea');
            input.addEventListener('input', () => this.updateCommentComposer(section));
            input.addEventListener('keydown', event => {
                if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
                    event.preventDefault();
                    if (!section.querySelector('.feed-comment-submit').disabled) section.querySelector('form').requestSubmit();
                }
            });
            section.querySelector('form').onsubmit = event => {
                event.preventDefault();
                this.submitComment(postData, section);
            };
            section.querySelector('.feed-reply-context button').onclick = () => this.setCommentReply(section, null);
            section.querySelector('input[type="file"]').onchange = event => this.selectCommentImage(section, event.target.files[0]);
            section.querySelector('.feed-comment-image-preview button').onclick = () => this.clearCommentImage(section);
            return section;
        },

        updateCommentComposer(section) {
            const state = section.thread;
            const input = section.querySelector('textarea');
            const busy = state.submitting || state.deleting !== null;
            input.style.height = 'auto';
            input.style.height = `${Math.min(input.scrollHeight, 120)}px`;
            input.disabled = busy;
            section.querySelector('input[type="file"]').disabled = busy;
            section.querySelector('.feed-comment-image-preview button').disabled = busy;
            section.querySelector('.feed-reply-context button').disabled = busy;
            section.querySelectorAll('.feed-comment-delete, .feed-comment-reply').forEach(button => {
                button.disabled = busy || state.loading;
            });
            const submit = section.querySelector('.feed-comment-submit');
            submit.disabled = busy || state.loading || (!input.value.trim() && !state.image) || input.value.length > 500;
            submit.textContent = state.submitting ? 'Posting...' : state.replyTo ? 'Reply' : 'Comment';
        },

        async loadCommentsForPost(postId, section) {
            const state = section.thread;
            if (state.loading) return false;
            state.loading = true;
            const list = section.querySelector('.feed-comments-list');
            const status = section.querySelector('.feed-comment-status');
            list.setAttribute('aria-busy', 'true');
            status.textContent = state.loaded ? '' : 'Loading comments...';
            this.updateCommentComposer(section);
            try {
                let result = await window.supabaseClient.from('comments')
                    .select(baseColumns + (state.features === false ? '' : ', parent_comment_id, image_url'), { count: 'exact' })
                    .eq('post_id', postId).order('created_at', { ascending: true });
                // Existing comments remain available before the additive SQL setup is applied.
                if (result.error && state.features !== false && missingSchema(result.error)) {
                    state.features = false;
                    result = await window.supabaseClient.from('comments').select(baseColumns, { count: 'exact' })
                        .eq('post_id', postId).order('created_at', { ascending: true });
                }
                if (result.error) throw result.error;
                state.features = state.features !== false;
                state.comments = result.data || [];
                state.count = result.count ?? state.comments.length;
                state.profiles = new Map(this.feedProfileMap || []);
                const authorIds = [...new Set(state.comments.map(row => row.author_id).filter(id => id && !state.profiles.has(id)))];
                if (authorIds.length) {
                    const { data: profiles, error } = await window.supabaseClient.from('user_profiles')
                        .select('id, user_email, full_name, avatar_url').in('id', authorIds);
                    if (!error) (profiles || []).forEach(profile => {
                        state.profiles.set(profile.id, profile);
                        if (profile.user_email) state.profiles.set(profile.user_email, profile);
                    });
                }
                state.likes.clear();
                state.liked.clear();
                state.likesAvailable = state.features;
                if (state.features && state.comments.length) {
                    const { data: likes, error } = await window.supabaseClient.from('comment_likes')
                        .select('comment_id, user_id').in('comment_id', state.comments.map(row => row.id));
                    if (error) state.likesAvailable = false;
                    else (likes || []).forEach(like => {
                        const id = String(like.comment_id);
                        state.likes.set(id, (state.likes.get(id) || 0) + 1);
                        if (like.user_id === this.currentUser?.id) state.liked.add(id);
                    });
                }
                section.querySelector('.feed-comment-image-picker').hidden = !state.features;
                state.loaded = true;
                this.renderCommentThread(section);
                this.updatePostCommentCount(section);
                status.textContent = '';
                return true;
            } catch (error) {
                console.error('Failed to load comments:', error);
                status.textContent = 'Could not load comments. ';
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.textContent = 'Try again';
                retry.onclick = () => this.loadCommentsForPost(postId, section);
                status.append(retry);
                return false;
            } finally {
                state.loading = false;
                list.setAttribute('aria-busy', 'false');
                this.updateCommentComposer(section);
            }
        },

        updatePostCommentCount(section) {
            const { postData, card, count } = section.thread;
            postData.comments_count = count;
            const counter = card.querySelector('.comment-btn span');
            if (counter) counter.textContent = count;
        },

        renderCommentThread(section) {
            const state = section.thread;
            const list = section.querySelector('.feed-comments-list');
            list.replaceChildren();
            if (!state.comments.length) {
                const empty = document.createElement('p');
                empty.className = 'feed-comments-empty';
                empty.textContent = 'Start the conversation. Share the first comment.';
                list.append(empty);
                return;
            }
            const ids = new Set(state.comments.map(comment => String(comment.id)));
            const roots = state.comments.filter(comment => !comment.parent_comment_id || !ids.has(String(comment.parent_comment_id)));
            const replies = new Map();
            state.comments.forEach(comment => {
                if (!comment.parent_comment_id) return;
                const parentId = String(comment.parent_comment_id);
                if (!replies.has(parentId)) replies.set(parentId, []);
                replies.get(parentId).push(comment);
            });
            roots.forEach(comment => {
                const row = this.createCommentElement(comment, state.profiles, section);
                const children = replies.get(String(comment.id)) || [];
                if (children.length) {
                    const thread = document.createElement('div');
                    thread.className = 'feed-comment-replies';
                    const expanded = state.expandedReplies.has(String(comment.id));
                    children.slice(0, expanded ? children.length : 1).forEach(reply => {
                        thread.append(this.createCommentElement(reply, state.profiles, section, true));
                    });
                    row.append(thread);
                    if (children.length > 1) {
                        const more = document.createElement('button');
                        more.type = 'button';
                        more.className = 'feed-replies-toggle';
                        more.innerHTML = icon(expanded ? 'up' : 'down');
                        more.append(document.createTextNode(expanded ? 'Hide replies' : `View ${children.length - 1} more ${children.length === 2 ? 'reply' : 'replies'}`));
                        more.setAttribute('aria-expanded', String(expanded));
                        more.onclick = () => {
                            if (expanded) state.expandedReplies.delete(String(comment.id));
                            else state.expandedReplies.add(String(comment.id));
                            this.renderCommentThread(section);
                            section.querySelector(`[data-comment-id="${comment.id}"] .feed-replies-toggle`)?.focus({ preventScroll: true });
                        };
                        row.append(more);
                    }
                }
                list.append(row);
            });
        },

        createCommentElement(comment, profiles = new Map(), section, isReply = false) {
            const state = section.thread;
            const row = document.createElement('article');
            row.className = `feed-comment-row${isReply ? ' is-reply' : ''}`;
            row.dataset.commentId = comment.id;
            const profile = profiles.get(comment.author_id) || profiles.get(comment.author_email);
            const name = profile?.full_name || comment.author_name || 'Learner';
            row.innerHTML = `
                <img class="feed-comment-avatar" alt="" loading="lazy" decoding="async" />
                <div class="feed-comment-bubble">
                    <div class="feed-comment-meta"><strong></strong><time></time></div>
                    <p class="feed-comment-text"></p>
                    <div class="feed-comment-actions"></div>
                </div>`;
            row.querySelector('img').src = profile?.avatar_url || `https://i.pravatar.cc/40?u=${encodeURIComponent(comment.author_id || 'default')}`;
            row.querySelector('strong').textContent = name;
            const time = row.querySelector('time');
            time.textContent = this.commentTimeAgo(comment.created_at);
            const date = commentDate(comment.created_at);
            if (!isNaN(date.getTime())) {
                time.dateTime = date.toISOString();
                time.title = date.toLocaleString('en-PH', { timeZone: 'Asia/Manila' });
            }
            row.querySelector('.feed-comment-text').textContent = comment.content || '';
            if (comment.image_url && this.safeCommentImageUrl(comment.image_url)) {
                const link = document.createElement('a');
                link.className = 'feed-comment-attachment';
                link.href = comment.image_url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.setAttribute('aria-label', `Open image attached by ${name}`);
                const image = document.createElement('img');
                image.src = comment.image_url;
                image.alt = `Image attached by ${name}`;
                image.loading = 'lazy';
                link.append(image);
                row.querySelector('.feed-comment-bubble').insertBefore(link, row.querySelector('.feed-comment-actions'));
            }
            const actions = row.querySelector('.feed-comment-actions');
            if (state.likesAvailable) {
                const like = document.createElement('button');
                like.type = 'button';
                like.className = 'feed-comment-like';
                like.innerHTML = `${icon('like')}<span>${state.likes.get(String(comment.id)) || 0}</span>`;
                this.updateCommentLikeButton(like, state.liked.has(String(comment.id)));
                like.disabled = state.pendingLikes.has(String(comment.id));
                like.onclick = () => this.toggleCommentLike(section, comment, like);
                actions.append(like);
            }
            if (state.features) {
                const reply = document.createElement('button');
                reply.type = 'button';
                reply.className = 'feed-comment-reply';
                reply.textContent = 'Reply';
                reply.setAttribute('aria-label', `Reply to ${name}`);
                reply.onclick = () => this.setCommentReply(section, comment);
                actions.append(reply);
                const children = state.comments.filter(child => String(child.parent_comment_id) === String(comment.id));
                if (children.length) {
                    const count = document.createElement('button');
                    count.type = 'button';
                    count.className = 'feed-comment-reply-count';
                    count.innerHTML = `${icon('message')}<span>${children.length}</span>`;
                    count.setAttribute('aria-label', `View ${children.length} replies`);
                    count.onclick = () => {
                        state.expandedReplies.add(String(comment.id));
                        this.renderCommentThread(section);
                        section.querySelector(`[data-comment-id="${comment.id}"] .feed-comment-replies`)?.scrollIntoView({ block: 'nearest' });
                    };
                    actions.append(count);
                }
            }
            if (this.canDeleteComment(comment)) {
                const remove = document.createElement('button');
                remove.type = 'button';
                remove.className = 'feed-comment-delete';
                remove.textContent = state.deleting === String(comment.id) ? 'Deleting...' : 'Delete';
                remove.setAttribute('aria-label', isReply ? 'Delete your reply' : 'Delete your comment');
                remove.disabled = state.deleting !== null || state.submitting || state.loading;
                remove.onclick = () => this.deleteComment(section, comment);
                actions.append(remove);
            }
            return row;
        },

        canDeleteComment(comment) {
            return !!this.currentUser?.id && this.currentUser.id !== 'guest' &&
                comment.author_id === this.currentUser.id;
        },

        async deleteComment(section, comment) {
            const state = section.thread;
            if (!this.canDeleteComment(comment) || state.deleting !== null || state.submitting || state.loading) return;
            const hasReplies = state.comments.some(row => String(row.parent_comment_id) === String(comment.id));
            if (!confirm(hasReplies ? 'Delete this comment and all its replies?' : 'Delete this comment?')) return;
            state.deleting = String(comment.id);
            this.renderCommentThread(section);
            this.updateCommentComposer(section);
            const status = section.querySelector('.feed-comment-status');
            status.textContent = 'Deleting comment...';
            try {
                const { data, error } = await window.supabaseClient.from('comments').delete()
                    .eq('id', comment.id).eq('post_id', state.postData.id).eq('author_id', this.currentUser.id).select('id');
                if (error) throw error;
                if (!data?.length) throw new Error('Comment was not deleted.');
                // The database cascades root deletion to its replies and likes.
                const removed = new Set(state.comments.filter(row => String(row.id) === String(comment.id) ||
                    String(row.parent_comment_id) === String(comment.id)).map(row => String(row.id)));
                state.comments = state.comments.filter(row => !removed.has(String(row.id)));
                state.count = Math.max(0, state.count - removed.size);
                removed.forEach(id => {
                    state.likes.delete(id);
                    state.liked.delete(id);
                    state.expandedReplies.delete(id);
                });
                if (state.replyTo && removed.has(String(state.replyTo.id))) this.setCommentReply(section, null);
                this.renderCommentThread(section);
                this.updatePostCommentCount(section);
                const refreshed = await this.loadCommentsForPost(state.postData.id, section);
                if (refreshed) {
                    if (!state.features) {
                        const { error: countError } = await window.supabaseClient.from('posts')
                            .update({ comments_count: state.count }).eq('id', state.postData.id);
                        if (countError) console.warn('Could not sync legacy comment count:', countError);
                    }
                    status.textContent = 'Comment deleted.';
                }
            } catch (error) {
                console.error('Failed to delete comment:', error);
                status.textContent = 'Could not delete your comment. Please try again.';
            } finally {
                state.deleting = null;
                this.renderCommentThread(section);
                this.updateCommentComposer(section);
            }
        },

        commentTimeAgo(timestamp) {
            const date = commentDate(timestamp);
            if (isNaN(date.getTime())) return 'just now';
            const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60000));
            if (!minutes) return 'just now';
            if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago`;
            const hours = Math.floor(minutes / 60);
            if (hours < 24) return `${hours} ${hours === 1 ? 'hour' : 'hours'} ago`;
            const days = Math.floor(hours / 24);
            if (days < 7) return `${days} ${days === 1 ? 'day' : 'days'} ago`;
            return date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' });
        },

        setCommentReply(section, comment) {
            const state = section.thread;
            if (state.submitting) return;
            state.replyTo = comment;
            const context = section.querySelector('.feed-reply-context');
            context.hidden = !comment;
            if (comment) {
                const profile = state.profiles.get(comment.author_id);
                context.querySelector('span').textContent = `Replying to ${profile?.full_name || comment.author_name || 'Learner'}`;
            }
            const input = section.querySelector('textarea');
            input.placeholder = comment ? 'Write a thoughtful reply...' : 'Write a thoughtful comment...';
            input.setAttribute('aria-label', comment ? 'Write a reply' : 'Write a comment');
            this.updateCommentComposer(section);
            input.focus();
        },

        safeCommentImageUrl(value) {
            try { return ['https:', 'http:'].includes(new URL(value, location.href).protocol); }
            catch { return false; }
        },

        selectCommentImage(section, file) {
            if (!file || section.thread.submitting) return;
            if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
                section.querySelector('.feed-comment-status').textContent = 'Choose a PNG, JPG, WebP, or GIF image under 5 MB.';
                section.querySelector('input[type="file"]').value = '';
                return;
            }
            this.clearCommentImage(section);
            section.thread.image = file;
            section.thread.imagePreview = URL.createObjectURL(file);
            const preview = section.querySelector('.feed-comment-image-preview');
            preview.querySelector('img').src = section.thread.imagePreview;
            preview.hidden = false;
            section.querySelector('.feed-comment-status').textContent = '';
            this.updateCommentComposer(section);
        },

        clearCommentImage(section) {
            const state = section.thread;
            if (state.imagePreview) URL.revokeObjectURL(state.imagePreview);
            state.image = null;
            state.imagePreview = null;
            section.querySelector('input[type="file"]').value = '';
            const preview = section.querySelector('.feed-comment-image-preview');
            preview.hidden = true;
            preview.querySelector('img').removeAttribute('src');
            this.updateCommentComposer(section);
        },

        updateCommentLikeButton(button, liked) {
            button.classList.toggle('is-liked', liked);
            button.setAttribute('aria-pressed', String(liked));
            button.setAttribute('aria-label', liked ? 'Unlike comment' : 'Like comment');
        },

        async toggleCommentLike(section, comment, button) {
            if (button.disabled || !this.currentUser?.id || this.currentUser.id === 'guest') return;
            const state = section.thread;
            const id = String(comment.id);
            if (state.pendingLikes.has(id)) return;
            const liked = state.liked.has(id);
            state.pendingLikes.add(id);
            button.disabled = true;
            try {
                const query = window.supabaseClient.from('comment_likes');
                const { error } = await (liked
                    ? query.delete().eq('comment_id', comment.id).eq('user_id', this.currentUser.id)
                    : query.insert({ comment_id: comment.id, user_id: this.currentUser.id }));
                if (error) throw error;
                if (liked) state.liked.delete(id); else state.liked.add(id);
                const count = Math.max(0, (state.likes.get(id) || 0) + (liked ? -1 : 1));
                state.likes.set(id, count);
                const currentButton = section.querySelector(`[data-comment-id="${comment.id}"] .feed-comment-like`);
                if (currentButton) {
                    currentButton.querySelector('span').textContent = count;
                    this.updateCommentLikeButton(currentButton, !liked);
                }
                section.querySelector('.feed-comment-status').textContent = '';
            } catch (error) {
                console.error('Failed to update comment like:', error);
                section.querySelector('.feed-comment-status').textContent = 'Could not save your like. Please try again.';
            } finally {
                state.pendingLikes.delete(id);
                button.disabled = false;
                const currentButton = section.querySelector(`[data-comment-id="${comment.id}"] .feed-comment-like`);
                if (currentButton) currentButton.disabled = false;
            }
        },

        async submitComment(postData, section) {
            const state = section.thread;
            const input = section.querySelector('textarea');
            const content = input.value.trim();
            if (state.submitting || state.deleting !== null || state.loading || (!content && !state.image) || content.length > 500) return;
            if (!this.currentUser?.id || this.currentUser.id === 'guest') {
                section.querySelector('.feed-comment-status').textContent = 'Sign in to join the discussion.';
                return;
            }
            if (this.isSpamAction('comment', postData.id)) {
                section.querySelector('.feed-comment-status').textContent = 'Please wait a moment before commenting again.';
                return;
            }
            state.submitting = true;
            this.updateCommentComposer(section);
            const status = section.querySelector('.feed-comment-status');
            status.textContent = 'Posting...';
            let uploadedPath = null;
            try {
                const profile = state.profiles.get(this.currentUser.id);
                const payload = {
                    post_id: postData.id, content, author_id: this.currentUser.id,
                    author_name: profile?.full_name || this.currentUser.user_metadata?.full_name || this.currentUser.email?.split('@')[0] || 'Learner',
                    author_email: this.currentUser.email
                };
                if (state.features) {
                    // Keep one reply level, even when responding to a reply.
                    payload.parent_comment_id = state.replyTo ? (state.replyTo.parent_comment_id || state.replyTo.id) : null;
                    payload.image_url = null;
                }
                if (state.image && state.features) {
                    const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
                    uploadedPath = `${this.currentUser.id}/${crypto.randomUUID()}.${extensions[state.image.type]}`;
                    const bucket = window.supabaseClient.storage.from('comment-images');
                    const { error } = await bucket.upload(uploadedPath, state.image, { contentType: state.image.type, upsert: false });
                    if (error) throw error;
                    payload.image_url = bucket.getPublicUrl(uploadedPath).data.publicUrl;
                }
                const { error } = await window.supabaseClient.from('comments').insert([payload]);
                if (error) throw error;
                uploadedPath = null; // The stored comment now owns this attachment.
                if (payload.parent_comment_id) state.expandedReplies.add(String(payload.parent_comment_id));
                input.value = '';
                state.submitting = false;
                this.clearCommentImage(section);
                this.setCommentReply(section, null);
                const refreshed = await this.loadCommentsForPost(postData.id, section);
                if (refreshed) {
                    // The SQL trigger owns counts after setup; retain compatibility with the old table.
                    if (!state.features) {
                        const { error: countError } = await window.supabaseClient.from('posts')
                            .update({ comments_count: state.count }).eq('id', postData.id);
                        if (countError) console.warn('Could not sync legacy comment count:', countError);
                    }
                    if (!status.textContent) status.textContent = 'Comment posted.';
                }
            } catch (error) {
                console.error('Failed to submit comment:', error);
                status.textContent = 'Could not post your comment. Your draft is saved here; please try again.';
                if (uploadedPath) {
                    try { await window.supabaseClient.storage.from('comment-images').remove([uploadedPath]); }
                    catch (cleanupError) { console.warn('Could not remove unused attachment:', cleanupError); }
                }
            } finally {
                state.submitting = false;
                this.updateCommentComposer(section);
            }
        }
    });
})();
