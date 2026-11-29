# Architecture rules
- Keep native microphone authorization and foreground screen-awake acquisition in a cancellable resource helper; browser monitoring must continue using getUserMedia without native calls.
- Use Web Audio for live analysis and never start the voice-recorder plugin's file recording; the plugin supplies native permission checks only, preserving local transient audio processing.
- Release microphone tracks, audio contexts and screen wake locks when monitoring stops or unmounts; cancelled asynchronous startup must release acquired resources as well.
- Keep iOS permission/icon configuration in a repeatable Mac preparation script instead of committing generated Xcode output; users generate native platforms locally.
- Keep the privacy policy accessible on a dedicated public route and distinguish bundled native processing from hosted-web analytics; unconfirmed operator details remain explicitly marked as a template.