# Records docs/terminal.mp4 from one live 1Claw run: vhs docs/demo.tape (from the repo root).
# The published docs/demo.mp4 wraps this clip in an animated intro and outro with music.
Output docs/terminal.mp4
Set Shell bash
Set FontSize 18
Set Width 1280
Set Height 720
Set Padding 28
Set Margin 24
Set MarginFill "#d79921"
Set BorderRadius 10
Set WindowBar RingsRight
Set WindowBarSize 36
Set TypingSpeed 25ms
Set Theme "Gruvbox Light"
Set WaitPattern /build \$$/

Hide
Type "export PS1='\[\e[1;33m\]build\[\e[0m\] \$ ' && alias access-map='node --env-file=.env src/cli.ts' && clear" Enter
Show
Type "# 01 goal: one read-only look at who can reach what in my 1Claw org" Enter
Type "access-map" Enter
Wait@30s
Sleep 6s
Type "# 02 in CI: --strict fails the job on any finding" Enter
Type `access-map --strict > /dev/null; echo "exit code: $?"` Enter
Wait@30s
Sleep 3s
