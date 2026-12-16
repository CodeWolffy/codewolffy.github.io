import type { APIRoute } from 'astro';
import { getBlogPostSlug } from '@/utils/content-paths';
import { getPublicBlogPosts } from '@/utils/posts';

export const prerender = true;

export async function getStaticPaths() {
  const posts = await getPublicBlogPosts();
  return posts.map((post) => ({
    params: { slug: getBlogPostSlug(post) },
    props: { body: post.body || '' },
  }));
}

export const GET: APIRoute = ({ props }) => {
  const body = typeof props.body === 'string' ? props.body : '';
  return new Response(body, {
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
    },
  });
};
