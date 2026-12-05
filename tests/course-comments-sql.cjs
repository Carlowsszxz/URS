// Run with PGLITE_MODULE pointing to an installed @electric-sql/pglite package.
// Exercises the SQL setup in an isolated PostgreSQL database, including RLS.
const { PGlite } = require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const sql = fs.readFileSync(path.join(__dirname, '..', 'ops', 'course-comments.sql'), 'utf8');
const deletePolicySql = fs.readFileSync(path.join(__dirname, '..', 'ops', 'course-comment-delete-policy.sql'), 'utf8');
const alice = '00000000-0000-0000-0000-000000000001';
const bob = '00000000-0000-0000-0000-000000000002';
async function run() {
    const db = new PGlite();
    try {
        await db.exec(`
            CREATE ROLE anon; CREATE ROLE authenticated;
            CREATE SCHEMA auth; CREATE SCHEMA storage;
            CREATE TABLE auth.users (id uuid PRIMARY KEY);
            INSERT INTO auth.users VALUES ('${alice}'), ('${bob}');
            CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
                $$ SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
            GRANT USAGE ON SCHEMA public, auth, storage TO authenticated, anon;
            GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated, anon;
            CREATE TABLE public.posts (id integer PRIMARY KEY, comments_count integer DEFAULT 0);
            INSERT INTO public.posts VALUES (1, 42), (2, 0);
            CREATE TABLE public.comments (id serial PRIMARY KEY, post_id integer REFERENCES public.posts(id) ON DELETE CASCADE,
                author_id uuid REFERENCES auth.users(id), content text NOT NULL, created_at timestamp DEFAULT now(),
                parent_comment_id integer REFERENCES public.comments(id) ON DELETE CASCADE,
                likes_count integer DEFAULT 0, reply_count integer DEFAULT 0);
            INSERT INTO public.comments (post_id, author_id, content) VALUES (1, '${alice}', 'Existing comment');
            CREATE POLICY comments_read ON public.comments FOR SELECT TO authenticated USING (true);
            CREATE POLICY comments_insert ON public.comments FOR INSERT TO authenticated WITH CHECK (author_id = auth.uid());
            CREATE POLICY comments_update ON public.comments FOR UPDATE TO authenticated USING (author_id = auth.uid()) WITH CHECK (author_id = auth.uid());
            -- Production has read/insert policies but no delete policy before this setup.
            GRANT SELECT, INSERT, UPDATE, DELETE ON public.comments TO authenticated;
            GRANT SELECT, INSERT ON public.comments TO anon;
            GRANT USAGE ON SEQUENCE public.comments_id_seq TO authenticated;
            GRANT USAGE ON SEQUENCE public.comments_id_seq TO anon;
            CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
            CREATE TABLE storage.objects (id serial PRIMARY KEY, bucket_id text REFERENCES storage.buckets(id), name text);
            ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
            CREATE POLICY existing_broad_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (true);
            CREATE FUNCTION storage.foldername(text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$ SELECT string_to_array($1, '/') $$;
            GRANT SELECT, INSERT, DELETE ON storage.objects TO authenticated;
            GRANT USAGE ON SEQUENCE storage.objects_id_seq TO authenticated;
        `);
        await db.exec(`ALTER TABLE comments ENABLE ROW LEVEL SECURITY;
            SET ROLE authenticated; SET request.jwt.claim.sub = '${alice}';`);
        assert.equal((await db.query('DELETE FROM comments WHERE id = 1 RETURNING id')).rows.length, 0,
            'Reproduces production: a DELETE grant without a DELETE policy silently affects no rows');
        await db.exec('RESET ROLE;');
        await db.exec(sql);
        await db.exec(sql); // Rerunning is safe and retains old content.
        assert.equal((await db.query('SELECT content FROM comments WHERE id = 1')).rows[0].content, 'Existing comment');
        assert.equal((await db.query('SELECT comments_count FROM posts WHERE id = 1')).rows[0].comments_count, 1);
        // Verify the full setup itself fixes deletion before testing the standalone repair.
        await db.exec(`BEGIN; SET LOCAL ROLE authenticated; SET LOCAL request.jwt.claim.sub = '${alice}';`);
        assert.equal((await db.query('DELETE FROM comments WHERE id = 1 RETURNING id')).rows.length, 1,
            'Full setup creates a working owner-only delete policy');
        await db.exec('ROLLBACK; DROP POLICY course_comments_delete_own ON public.comments;');
        await db.exec(deletePolicySql);
        await db.exec(deletePolicySql); // Repair is repeatable and does not modify comment data.
        assert.equal((await db.query('SELECT content FROM comments WHERE id = 1')).rows[0].content, 'Existing comment');
        await db.exec(`SET ROLE authenticated; SET request.jwt.claim.sub = '${alice}';`);
        const insert = async (post, content, parent = null, image = null) => (await db.query(
            'INSERT INTO comments (post_id, author_id, content, parent_comment_id, image_url) VALUES ($1, auth.uid(), $2, $3, $4) RETURNING id',
            [post, content, parent, image])).rows[0].id;
        const root = await insert(1, 'New comment');
        const reply = await insert(1, 'A reply', root);
        const imageOnly = await insert(1, '', null, 'https://example.com/test.png');
        const selfReply = await insert(1, 'My reply to my own comment', root);
        assert.equal((await db.query('DELETE FROM comments WHERE id = $1 AND post_id = 1 AND author_id = auth.uid() RETURNING id', [selfReply])).rows.length, 1,
            'Owner can independently delete a reply to their own comment');
        assert.equal((await db.query('SELECT id FROM comments WHERE id = $1', [root])).rows.length, 1,
            'Deleting a self-reply preserves the parent comment');
        await assert.rejects(() => insert(2, 'Wrong post', root), /same post/);
        await assert.rejects(() => insert(1, 'Too deep', reply), /top-level comment/);
        await assert.rejects(() => insert(1, ''), /text or an image/);
        await assert.rejects(() => insert(1, 'x'.repeat(501)), /500 characters/);
        await assert.rejects(() => insert(1, '', null, 'javascript:alert(1)'), /HTTPS/);
        await assert.rejects(() => db.query('UPDATE comments SET parent_comment_id = id WHERE id = $1', [root]), /another thread/);
        await assert.rejects(() => db.query('UPDATE comments SET post_id = 2 WHERE id = $1', [root]), /another thread/);
        await assert.rejects(() => db.query('INSERT INTO comments (post_id, author_id, content) VALUES (1, $1, $2)', [bob, 'Forged']), /own comments|row-level/);
        await db.query('INSERT INTO comment_likes (comment_id, user_id) VALUES ($1, auth.uid())', [root]);
        await assert.rejects(() => db.query('INSERT INTO comment_likes (comment_id, user_id) VALUES ($1, auth.uid())', [root]), /duplicate/);
        await assert.rejects(() => db.query('INSERT INTO comment_likes (comment_id, user_id) VALUES ($1, $2)', [reply, bob]), /row-level/);
        await db.exec(`SET request.jwt.claim.sub = '${bob}';`);
        assert.equal((await db.query('DELETE FROM comments WHERE id = $1 RETURNING id', [root])).rows.length, 0,
            'Another learner cannot delete the root comment');
        assert.equal((await db.query('DELETE FROM comments WHERE id = $1 RETURNING id', [reply])).rows.length, 0,
            'Another learner cannot delete its reply');
        const otherReply = await insert(1, 'Another learner replies', root);
        assert.equal((await db.query('SELECT * FROM comment_likes')).rows.length, 1, 'Signed-in learners can read likes');
        await db.query('DELETE FROM comment_likes WHERE comment_id = $1', [root]);
        assert.equal((await db.query('SELECT * FROM comment_likes')).rows.length, 1, 'Another learner cannot remove a like');
        await db.query('INSERT INTO comment_likes (comment_id, user_id) VALUES ($1, auth.uid())', [reply]);
        await db.exec(`SET request.jwt.claim.sub = '${alice}';`);
        await db.query('INSERT INTO storage.objects (bucket_id, name) VALUES ($1, $2)', ['comment-images', `${alice}/photo.png`]);
        await assert.rejects(() => db.query('INSERT INTO storage.objects (bucket_id, name) VALUES ($1, $2)', ['comment-images', `${bob}/forged.png`]), /row-level/);
        await db.exec(`SET request.jwt.claim.sub = '${bob}';`);
        await db.query('DELETE FROM storage.objects WHERE name = $1', [`${alice}/photo.png`]);
        assert.equal((await db.query('SELECT * FROM storage.objects')).rows.length, 1, 'Another learner cannot delete an attachment');
        await db.exec(`SET request.jwt.claim.sub = '${alice}';`);
        await db.query('DELETE FROM storage.objects WHERE name = $1', [`${alice}/photo.png`]);
        assert.equal((await db.query('SELECT * FROM storage.objects')).rows.length, 0);
        assert.equal((await db.query('DELETE FROM comments WHERE id = $1 RETURNING id', [root])).rows.length, 1, 'Owner can delete their root comment');
        assert.equal((await db.query('SELECT * FROM comments WHERE id = $1', [reply])).rows.length, 0, 'Deleting root cascades to replies');
        assert.equal((await db.query('SELECT * FROM comments WHERE id = $1', [otherReply])).rows.length, 0,
            'Deleting an owned root also cascades to another learner\'s reply');
        assert.equal((await db.query('SELECT * FROM comment_likes')).rows.length, 0, 'Deleting comments cascades to all likes');
        await db.exec('RESET ROLE;');
        assert.equal((await db.query('SELECT comments_count FROM posts WHERE id = 1')).rows[0].comments_count, 2);
        assert.equal((await db.query('SELECT id FROM comments WHERE id = $1', [imageOnly])).rows.length, 1);
        await db.exec("SET ROLE anon; SET request.jwt.claim.sub = '';");
        await assert.rejects(() => db.query('SELECT * FROM comment_likes'), /permission denied/);
        await assert.rejects(() => db.query('INSERT INTO comments (post_id, author_id, content) VALUES (1, $1, $2)', [alice, 'Unsigned']), /row-level/);
        await db.exec('RESET ROLE; DELETE FROM posts WHERE id = 1;');
        assert.equal((await db.query('SELECT * FROM comments')).rows.length, 0, 'Deleting a post cascades safely');
        console.log('PASS: reproduced missing-delete-policy failure, full setup and standalone repair, self-reply deletion, owner-only root/reply deletion, repeatable SQL, preserved comments, valid replies and image-only comments, thread and ownership enforcement, unique likes, RLS, owner-only storage writes, cascades, and authoritative counts.');
    } finally { await db.close(); }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
