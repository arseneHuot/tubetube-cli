import { out } from "../ui.js";

const COMMANDS =
  "login logout whoami credits create list get watch download assets delete styles engines options completion version help";

/**
 * Scripts d'autocomplétion. Volontairement statiques (pas d'appel réseau à
 * chaque tabulation) : ils complètent les commandes et les drapeaux, pas les
 * identifiants de vidéos.
 */
export function completion(_values, positionals) {
  const shell = positionals[0];
  if (shell === "zsh") return out(ZSH);
  if (shell === "bash") return out(BASH);
  if (shell === "fish") return out(FISH);
  throw new Error("Usage: tubetube completion <zsh|bash|fish>");
}

const BASH = `# tubetube completion (bash) — add to ~/.bashrc:
#   source <(tubetube completion bash)
_tubetube() {
  local cur prev
  cur="\${COMP_WORDS[COMP_CWORD]}"
  prev="\${COMP_WORDS[COMP_CWORD-1]}"
  if [ "\$COMP_CWORD" -eq 1 ]; then
    COMPREPLY=( \$(compgen -W "${COMMANDS}" -- "\$cur") )
    return
  fi
  case "\${COMP_WORDS[1]}" in
    create) COMPREPLY=( \$(compgen -W "--title --type --format --lyrics --lyrics-file --style --style-text --engine --scene-duration --duration --music-style --voice --image-model --upscale --motion --language --from --params-file --tags --description --wait --download --dry-run --json" -- "\$cur") ) ;;
    list) COMPREPLY=( \$(compgen -W "--limit --status --cursor --json" -- "\$cur") ) ;;
    download) COMPREPLY=( \$(compgen -W "--all --asset --output-dir --url-only --json" -- "\$cur") ) ;;
    watch) COMPREPLY=( \$(compgen -W "--interval --json" -- "\$cur") ) ;;
    delete) COMPREPLY=( \$(compgen -W "--yes --json" -- "\$cur") ) ;;
    completion) COMPREPLY=( \$(compgen -W "zsh bash fish" -- "\$cur") ) ;;
    *) COMPREPLY=( \$(compgen -W "--json --help" -- "\$cur") ) ;;
  esac
}
complete -F _tubetube tubetube`;

const ZSH = `# tubetube completion (zsh) — add to ~/.zshrc:
#   source <(tubetube completion zsh)
_tubetube() {
  local -a commands
  commands=(${COMMANDS.split(" ")
    .map((c) => `'${c}'`)
    .join(" ")})
  if (( CURRENT == 2 )); then
    _describe 'command' commands
    return
  fi
  case "\${words[2]}" in
    create) _arguments '--title=[Video title]' '--type=[song|narration|dialogue]' '--format=[16:9|9:16]' '--lyrics-file=[Text file]:file:_files' '--style=[Visual style]' '--engine=[Video engine]' '--scene-duration=[Seconds]' '--duration=[Target seconds]' '--wait[Follow progress]' '--download[Download when done]' '--dry-run[Only show the price]' ;;
    list) _arguments '--limit=[Max rows]' '--status=[queued|processing|completed|failed]' ;;
    download) _arguments '--all[Every file]' '--asset=[video|archive|all]' '--output-dir=[Folder]:directory:_directories' '--url-only[Print URLs]' ;;
    completion) compadd zsh bash fish ;;
  esac
}
compdef _tubetube tubetube`;

const FISH = `# tubetube completion (fish) — save to ~/.config/fish/completions/tubetube.fish
complete -c tubetube -f
${COMMANDS.split(" ")
  .map((cmd) => `complete -c tubetube -n "__fish_use_subcommand" -a "${cmd}"`)
  .join("\n")}
complete -c tubetube -n "__fish_seen_subcommand_from create" -l title -r
complete -c tubetube -n "__fish_seen_subcommand_from create" -l style -r
complete -c tubetube -n "__fish_seen_subcommand_from create" -l lyrics-file -r -F
complete -c tubetube -n "__fish_seen_subcommand_from create" -l wait
complete -c tubetube -n "__fish_seen_subcommand_from create" -l dry-run
complete -c tubetube -n "__fish_seen_subcommand_from completion" -a "zsh bash fish"`;
