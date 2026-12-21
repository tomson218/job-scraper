"""Google integration: Gmail and Google Calendar of the user's own Google account (OAuth 2.0, REST over requests).

The user creates their own OAuth client in Google Cloud and saves it as data/google_client_secret.json; the tokens
stay in the database. Nothing is sent to Google except what the user turns on: the top-offers e-mail (Gmail),
interview events (Calendar) and reading the inbox for interview invitations.
"""
