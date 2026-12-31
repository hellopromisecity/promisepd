/** Name of the cookie that holds a visitor's session.
 *
 *  By default the Supabase client derives this name from the address of the
 *  Supabase API ("sb-<first label of the host>-auth-token"). It is fixed here
 *  instead, so a visitor stays signed in when that address changes: the site
 *  moved from Supabase's cloud to the company's own server at the end of 2026,
 *  and the cookie every member already has keeps working. Do not change it. */
export const AUTH_COOKIE_NAME = "sb-comjquvdddjcuojxkhwz-auth-token";
