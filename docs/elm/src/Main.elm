port module Main exposing (Model, Msg, Terminal, main)

import Browser
import Html exposing (Html, a, b, button, code, div, form, h2, input, label, li, ol, p, pre, span, strong, text)
import Html.Attributes exposing (attribute, class, disabled, for, href, id, maxlength, type_, value)
import Html.Events exposing (on, onClick, onInput, onSubmit)
import Json.Decode as Decode
import Json.Encode as Encode
import Lab exposing (Action(..), Feedback(..), State(..))
import LineEditor
import Race exposing (Client(..), Race, Step(..))


port execute : Lab.Request -> Cmd msg


port response : (Decode.Value -> msg) -> Sub msg


type Terminal
    = Loading
    | Active
    | Unavailable


type alias Model =
    { lab : Lab.Model
    , terminal : Terminal
    , editor : LineEditor.Editor
    , field : String
    , queue : List Action
    }


type Msg
    = Run Action
    | Edit String
    | Answer Decode.Value
    | Mounted
    | Keys String
    | Paste String
    | Failed


fresh : LineEditor.Editor
fresh =
    LineEditor.init { limit = 96, historyLimit = 16 }


example : String
example =
    "counter inc done"


init : Decode.Value -> ( Model, Cmd Msg )
init flags =
    let
        capabilities : Decode.Decoder Lab.Model
        capabilities =
            Decode.map2 Lab.init (Decode.field "atomic" Decode.bool) (Decode.field "lua" Decode.bool)
    in
    ( { lab = Result.withDefault (Lab.init False False) (Decode.decodeValue capabilities flags)
      , terminal = Loading
      , editor = fresh
      , field = example
      , queue = []
      }
    , Cmd.none
    )


dispatch : Model -> ( Model, Cmd Msg )
dispatch model =
    case model.queue of
        [] ->
            ( model, Cmd.none )

        action :: rest ->
            if Lab.canRun model.lab then
                let
                    ( lab, request ) =
                        Lab.start action model.lab

                    updated : Model
                    updated =
                        if request |> Maybe.map .reset |> Maybe.withDefault False then
                            { model | lab = lab, editor = fresh, field = example, queue = rest }

                        else
                            { model | lab = lab, queue = rest }
                in
                case request of
                    Just job ->
                        ( updated, execute job )

                    Nothing ->
                        dispatch updated

            else
                ( model, Cmd.none )


update : Msg -> Model -> ( Model, Cmd Msg )
update msg model =
    case msg of
        Run action ->
            dispatch { model | queue = model.queue ++ [ action ] }

        Edit line ->
            ( { model | field = line }, Cmd.none )

        Answer payload ->
            dispatch { model | lab = Lab.receive payload model.lab }

        Mounted ->
            ( { model | terminal = Active }, Cmd.none )

        Paste chunk ->
            ( { model | editor = LineEditor.paste chunk model.editor }, Cmd.none )

        Keys chunk ->
            let
                ( editor, lines ) =
                    LineEditor.feed chunk model.editor
            in
            if List.length lines + List.length model.queue > 16 then
                update Failed model

            else
                dispatch { model | editor = editor, queue = model.queue ++ List.map Submit lines }

        Failed ->
            ( { model | terminal = Unavailable }, Cmd.none )


terminalEvent : Decode.Decoder Msg
terminalEvent =
    let
        decode : String -> Decode.Decoder Msg
        decode tag =
            case tag of
                "mounted" ->
                    Decode.succeed Mounted

                "keys" ->
                    Decode.map Keys (Decode.field "data" Decode.string)

                "paste" ->
                    Decode.map Paste (Decode.field "data" Decode.string)

                _ ->
                    Decode.succeed Failed
    in
    Decode.oneOf
        [ Decode.field "detail" (Decode.field "tag" Decode.string |> Decode.andThen decode)
        , Decode.succeed Failed
        ]


screen : Model -> Encode.Value
screen model =
    let
        line : { text : String, cursor : Int }
        line =
            LineEditor.snapshot model.editor

        race : Race
        race =
            model.lab.race
    in
    Encode.object
        [ ( "output", Encode.list Encode.string [ "Split " ++ String.fromInt race.split ++ " / Atomic " ++ String.fromInt race.total ] )
        , ( "prefix", Encode.string "step > " )
        , ( "text", Encode.string line.text )
        , ( "cursor", Encode.int line.cursor )
        ]


terminalView : Model -> Html Msg
terminalView model =
    case model.terminal of
        Unavailable ->
            div [ id "terminal" ] [ p [] [ text "Terminal unavailable. Use the command field below." ] ]

        _ ->
            div [ id "terminal" ]
                [ p []
                    [ text
                        (if model.terminal == Loading then
                            "Starting the terminal…"

                         else
                            "Type a sequence or a counter command and press Enter. Use ↑ to recall a line."
                        )
                    ]
                , Html.node "counter-terminal"
                    [ id "tty"
                    , attribute "aria-label" "Type A or B, a counter command, help or reset. Press Enter to run."
                    , on "terminal" terminalEvent
                    , attribute "data-frame" (Encode.encode 0 (screen model))
                    ]
                    []
                ]


clientButton : Lab.Model -> Client -> Html Msg
clientButton lab client =
    let
        name : String
        name =
            Race.name client

        next : Maybe Step
        next =
            Race.next client lab.race

        action : String
        action =
            case next of
                Just (Write _ number) ->
                    "Write " ++ String.fromInt number

                _ ->
                    "Read"
    in
    button
        [ attribute "data-client" name
        , disabled (not (Lab.canRun lab) || next == Nothing)
        , onClick (Run (Submit name))
        ]
        [ text (name ++ " · " ++ action) ]


controls : Model -> Html Msg
controls model =
    let
        busy : Bool
        busy =
            not (Lab.canRun model.lab)

        preset : String -> String -> Html Msg
        preset sequence description =
            button [ attribute "data-sequence" sequence, disabled busy, onClick (Run (Preset sequence)) ]
                [ text (description ++ " · " ++ sequence) ]
    in
    div [ class "controls" ]
        [ div [ class "line" ]
            [ strong [] [ text "Virtual clients" ]
            , button [ id "reset", disabled busy, onClick (Run (Submit "reset")) ] [ text "Reset all ↺" ]
            ]
        , h2 [ id "heading" ] [ text "Make an update disappear" ]
        , div [ id "inputs" ]
            [ p [] [ text "Tap a client once to read, again to write. Try ", b [] [ text "A B A B" ], text " so both read the same value. Each write also finishes one atomic increment." ]
            , div [ class "buttons" ] (List.map (clientButton model.lab) [ A, B ])
            , div [ class "presets" ] [ preset "ABAB" "Overlap", preset "AABB" "In order" ]
            , terminalView model
            ]
        ]


plot : Lab.Model -> Html Msg
plot lab =
    let
        race : Race
        race =
            lab.race

        step : Step -> Html Msg
        step action =
            let
                description : String
                description =
                    Race.stepLabel action
            in
            li [ class (String.left 1 description) ] [ text description ]

        engine : String
        engine =
            if lab.atomic then
                "WASM atomic add"

            else
                "Elm simulation"
    in
    div [ class "plot" ]
        [ div [ class "line" ] [ strong [] [ text "Counter / done" ], span [ id "engine" ] [ text engine ] ]
        , div [ attribute "aria-live" "polite", attribute "aria-atomic" "true" ]
            [ div [ class "totals" ]
                [ div [] [ text "Read + write", b [ id "split" ] [ text (String.fromInt race.split) ] ]
                , div [] [ text "Atomic inc", b [ id "safe" ] [ text (String.fromInt race.total) ] ]
                ]
            , p [ id "status" ] [ text (Race.summary race) ]
            ]
        , div [ class "line" ] [ strong [] [ text "Step history" ], span [ id "steps" ] [ text (String.fromInt (List.length race.trace) ++ " / 12") ] ]
        , ol [ id "trace" ] (List.map step race.trace)
        , p [ class "caption" ]
            [ text "You control two simulated clients. They share a count separate from the command field."
            , a [ href "#native-run" ] [ text "See the measured Linux run ↓" ]
            ]
        ]


outputView : State -> Html Msg
outputView state =
    div [ id "output", attribute "role" "status" ]
        (case state of
            Running _ _ _ ->
                [ text "Running…" ]

            Ready Summary ->
                [ text "Commands use a separate counter. Start with ", code [] [ text "done = 0" ], text ". Run the example or create your own counter." ]

            Ready Instructions ->
                [ pre [] [ text "A or B    Read, then write\nABAB      Interleave two updates\nreset     Clear both workspaces\n↑ ↓       Browse recent commands\n← →       Move the insertion point\ncounter --help    Show CLI usage" ] ]

            Ready (Problem message) ->
                [ p [ class "error" ] [ text message ] ]

            Ready (Completed line output) ->
                [ div [ class "line" ] [ strong [ id "invocation" ] [ text line ], span [ id "exit" ] [ text ("Exit " ++ String.fromInt output.code) ] ]
                , pre [ id "stdout" ] [ text output.stdout ]
                , pre [ id "stderr", class "error" ] [ text output.stderr ]
                ]
        )


commands : Model -> Html Msg
commands model =
    let
        busy : Bool
        busy =
            not (Lab.canRun model.lab)

        run : String -> String -> Html Msg
        run line description =
            button [ disabled busy, onClick (Run (Submit line)) ] [ text description ]
    in
    div [ class "commands" ]
        [ div []
            [ form [ onSubmit (Run (Submit model.field)) ]
                [ label [ for "command" ] [ text "Run a command" ]
                , div [ class "entry" ]
                    [ input [ id "command", value model.field, maxlength 96, attribute "spellcheck" "false", attribute "autocapitalize" "off", onInput Edit ] []
                    , button [ type_ "submit", disabled busy ] [ text "Run" ]
                    ]
                ]
            , div [ class "choices" ] [ run "counter list" "List", run "counter --help" "CLI help", run "help" "Keys" ]
            , p [ class "caption" ]
                [ text
                    (if model.lab.lua then
                        "The CLI runs in Lua with 16 temporary counters, simple names and integers up to nine digits. For file locks, shared memory or a shell, "

                     else
                        "Lua could not start. To try the CLI, "
                    )
                , a [ href "#install" ] [ text "install locally" ]
                , text "."
                ]
            ]
        , outputView model.lab.state
        ]


view : Model -> Html Msg
view model =
    div [ class "workspace" ] [ controls model, plot model.lab, commands model ]


main : Program Decode.Value Model Msg
main =
    Browser.element
        { init = init
        , view = view
        , update = update
        , subscriptions = \_ -> response Answer
        }
