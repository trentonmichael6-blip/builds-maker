import { EventBus } from 'app/utils/observable';

/** Thrown when something needs a Bungie sign-in and there isn't one. */
export class SignInNeeded extends Error {
  constructor() {
    super('Sign in with Bungie to do that.');
    this.name = 'SignInNeeded';
  }
}

/** Fires with what the person was trying to do, to show the sign-in sheet. */
export const askToSignIn$ = new EventBus<string>();
